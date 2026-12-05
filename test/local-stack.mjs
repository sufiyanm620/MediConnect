import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const project = fileURLToPath(new URL("../", import.meta.url));
export const host = "127.0.0.1";
export const patient = { name: "Smoke Patient", email: "patient@example.test", password: "test-patient-password" };
export const doctor = { name: "Smoke Doctor", email: "doctor@example.test", password: "test-doctor-password" };
export const admin = { email: "admin@example.test", password: "test-admin-password" };

export async function freePort() {
  const server = createServer();
  server.listen(0, host);
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  await once(server, "close");
  return port;
}

export function start(command, args, env, capture = false) {
  const child = spawn(command, args, { cwd: project, env, stdio: capture ? ["ignore", "pipe", "pipe"] : "ignore" });
  const processState = { child, output: "" };
  for (const stream of [child.stdout, child.stderr]) stream?.on("data", (chunk) => {
    processState.output = (processState.output + chunk.toString()).slice(-65536);
  });
  child.on("error", (error) => { processState.error = error; });
  return processState;
}

export async function stop(processState) {
  if (!processState) return;
  const { child } = processState;
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  const closed = once(child, "close");
  child.kill("SIGTERM");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 5000);
  try {
    await closed;
  } finally {
    clearTimeout(timeout);
  }
}

export async function waitFor(processState, name, probe) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (processState.error) throw new Error(`Could not start ${name}: ${processState.error.code}`);
    if (processState.child.exitCode !== null) throw new Error(`${name} exited before becoming ready`);
    try {
      if (await probe()) return;
    } catch {
      // The child can still be starting.
    }
    await delay(200);
  }
  throw new Error(`${name} did not become ready`);
}


export async function localStack({ poolSize, instances = 2 } = {}) {
  const entries = await readdir(project);
  if (entries.some((name) => name.startsWith(".env") && name !== ".env.example")) {
    throw new Error("Use a test checkout without runtime dotenv files");
  }
  const sandbox = await mkdtemp(join(tmpdir(), "mediconnect-test-"));
  const apps = [];
  let mongo;
  const close = async () => {
    try { await Promise.all(apps.map(({ process }) => stop(process))); }
    finally { try { await stop(mongo); } finally { await rm(sandbox, { recursive: true, force: true }); } }
  };
  try {
    const dbPath = join(sandbox, "mongo");
    await mkdir(dbPath);
    const dbPort = await freePort();
    const databaseUri = `mongodb://${host}:${dbPort}/mediconnect_smoke`;
    const uri = `${databaseUri}?directConnection=true`;
    const childEnv = { PATH: process.env.PATH, TMPDIR: sandbox };

    mongo = start("mongod", [
      "--bind_ip", host, "--port", String(dbPort), "--dbpath", dbPath, "--nounixsocket", "--replSet", "smoke",
    ], childEnv);

    await waitFor(mongo, "temporary MongoDB", async () => {
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 250 });
      try {
        const status = await client.db("admin").command({ serverStatus: 1 });
        return Number(status.pid) === mongo.child.pid;
      } finally {
        await client.close();
      }
    });

    const client = new MongoClient(uri);
    try {
      await client.db("admin").command({ replSetInitiate: { _id: "smoke", members: [{ _id: 0, host: `${host}:${dbPort}` }] } });
      await waitFor(mongo, "temporary MongoDB primary", async () =>
        (await client.db("admin").command({ hello: 1 })).isWritablePrimary);
    } finally {
      await client.close();
    }

    const serverEnv = {
      ...childEnv,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      MONGODB_URI: uri,
      AUTH_SECRET: randomBytes(32).toString("hex"),
      ADMIN_EMAIL: admin.email,
      ADMIN_PASSWORD: admin.password,
      CLOUDINARY_CLOUD_NAME: "",
      CLOUDINARY_API_KEY: "",
      CLOUDINARY_API_SECRET: "",
      ...(poolSize && { MONGODB_MAX_POOL_SIZE: String(poolSize) }),
    };
    const startInstance = (port) => start(process.execPath, [
      "node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(port),
    ], serverEnv, true);
    for (let index = 0; index < instances; index++) {
      const port = await freePort();
      apps.push({ url: `http://${host}:${port}`, process: startInstance(port) });
    }
    await Promise.all(apps.map(({ url, process }) =>
      waitFor(process, "Next.js production server (run npm run build first)", async () => {
        const response = await fetch(url + "/api/health/live", { signal: AbortSignal.timeout(1000) });
        await response.body?.cancel();
        return response.ok;
      })
    ));
    return { sandbox, uri: databaseUri, env: serverEnv, apps, close };
  } catch (error) {
    await close();
    throw error;
  }
}

export function requestTo(base, path, { method = "GET", body, cookie, origin = base, authorization } = {}) {
  const target = new URL(path, base);
  if (!["127.0.0.1", "localhost"].includes(target.hostname) || target.origin !== base || target.protocol !== "http:" || target.username || target.password) {
    throw new Error("Test requests must stay on the selected loopback origin");
  }
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (authorization) headers.authorization = authorization;
  if (method !== "GET" && origin) headers.origin = origin;
  if (body !== undefined) headers["content-type"] = "application/json";
  return fetch(target, {
    method, headers, redirect: "manual", signal: AbortSignal.timeout(10000),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function read(response, status) {
  const data = await response.json();
  assert.equal(response.status, status, data?.error);
  return data;
}

export async function signIn(request, path, account, expectedCookie, method = "POST") {
  const response = await request(path, { method, body: account });
  const payload = await read(response, 200);
  assert.equal("token" in payload, false);
  const session = response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${expectedCookie}=`));
  assert.ok(session, `The server must set the ${expectedCookie} cookie`);
  assert.match(session.slice(session.indexOf(";")), /HttpOnly/i);
  assert.match(session.slice(session.indexOf(";")), /Secure/i);
  return session.split(";", 1)[0];
}
