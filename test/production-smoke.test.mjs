import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import { after, before, test } from "node:test";

const project = fileURLToPath(new URL("../", import.meta.url));
const host = "127.0.0.1";
const patient = { name: "Smoke Patient", email: "patient@example.test", password: "test-patient-password" };
const doctor = { name: "Smoke Doctor", email: "doctor@example.test", password: "test-doctor-password" };
const admin = { email: "admin@example.test", password: "test-admin-password" };
let sandbox;
let mongo;
let app;
let baseUrl;

async function freePort() {
  const server = createServer();
  server.listen(0, host);
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  await once(server, "close");
  return port;
}

function start(command, args, env) {
  const child = spawn(command, args, { cwd: project, env, stdio: "ignore" });
  const processState = { child };
  child.on("error", (error) => { processState.error = error; });
  return processState;
}

async function stop(processState) {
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

async function waitFor(processState, name, probe) {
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

before(async () => {
  sandbox = await mkdtemp(join(tmpdir(), "mediconnect-smoke-"));
  const dbPath = join(sandbox, "mongo");
  await mkdir(dbPath);
  const dbPort = await freePort();
  const uri = `mongodb://${host}:${dbPort}/mediconnect_smoke?directConnection=true`;
  const childEnv = { PATH: process.env.PATH, TMPDIR: sandbox };

  mongo = start("mongod", [
    "--bind_ip", host, "--port", String(dbPort), "--dbpath", dbPath, "--nounixsocket",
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

  const port = await freePort();
  baseUrl = `http://${host}:${port}`;
  app = start(process.execPath, [
    "node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(port),
  ], {
    ...childEnv,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    MONGODB_URI: uri,
    AUTH_SECRET: "mediconnect-isolated-smoke-test-only",
    ADMIN_EMAIL: admin.email,
    ADMIN_PASSWORD: admin.password,
  });
  await waitFor(app, "Next.js production server (run npm run build first)", async () => {
    const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1000) });
    await response.body?.cancel();
    return response.ok;
  });
}, { timeout: 60000 });

after(async () => {
  try {
    await stop(app);
  } finally {
    try {
      await stop(mongo);
    } finally {
      if (sandbox) await rm(sandbox, { recursive: true, force: true });
    }
  }
});

function request(path, { method = "GET", body, cookie } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  return fetch(new URL(path, baseUrl), {
    method, headers, redirect: "manual", signal: AbortSignal.timeout(10000),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function read(response, status) {
  assert.equal(response.status, status);
  return response.json();
}

async function signIn(path, account, expectedCookie, method = "POST") {
  const response = await request(path, { method, body: account });
  await read(response, 200);
  const session = response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${expectedCookie}=`));
  assert.ok(session, `The server must set the ${expectedCookie} cookie`);
  assert.match(session.slice(session.indexOf(";")), /HttpOnly/i);
  return session.split(";", 1)[0];
}

test("public discovery and protected pages respond in production mode", async () => {
  const directory = await request("/doctors");
  assert.equal(directory.status, 200);
  assert.match(await directory.text(), /Browse through the doctors/);
  const protectedPage = await request("/admin/dashboard");
  assert.equal(protectedPage.status, 307);
  assert.equal(new URL(protectedPage.headers.get("location"), baseUrl).pathname, "/admin/login");
  await read(await request("/api/admin/stats"), 401);
});

test("patient, doctor and admin complete a synthetic appointment through the API", async () => {
  await read(await request("/api/users", { method: "POST", body: patient }), 201);
  const patientCookie = await signIn("/api/users", patient, "patientToken", "PUT");
  const adminCookie = await signIn("/api/admin/login", admin, "adminToken");
  const { doctor: created } = await read(await request("/api/doctors", {
    method: "POST",
    cookie: adminCookie,
    body: { ...doctor, specialization: "General physician", fees: "$50", address: ["Test clinic"] },
  }), 201);
  const doctorCookie = await signIn("/api/doctors/login", doctor, "doctorToken");
  const allCookies = [patientCookie, doctorCookie, adminCookie].join("; ");
  const bookingPage = `/doctors/${created.slug}/book`;
  assert.equal((await request(bookingPage, { cookie: patientCookie })).status, 200);
  assert.equal((await request(bookingPage, { cookie: doctorCookie })).status, 307);

  const directory = await read(await request("/api/doctors"), 200);
  assert.equal(directory.some((entry) => entry._id === created._id), true);
  const profile = await read(await request(`/api/doctors/${created.slug}`), 200);
  assert.equal(profile.name, doctor.name);
  assert.equal((await read(await request("/api/profile", { cookie: patientCookie }), 200)).email, patient.email);

  const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const time = "09:00 AM";
  const booking = {
    doctor: doctor.name, doctorId: created._id, date, time, symptoms: "Synthetic consultation",
  };
  await read(await request("/api/appointments?scope=patient", {
    method: "POST", cookie: doctorCookie, body: booking,
  }), 401);
  const { id } = await read(await request("/api/appointments?scope=patient", {
    method: "POST", cookie: patientCookie, body: booking,
  }), 201);
  const slots = await read(await request(`/api/appointments?scope=patient&slotDoctor=${created._id}&slotDate=${date}`, {
    cookie: patientCookie,
  }), 200);
  assert.deepEqual(slots.bookedSlots, [time]);

  const doctorAppointments = await read(await request("/api/appointments?scope=doctor", {
    cookie: doctorCookie,
  }), 200);
  assert.equal(doctorAppointments.find((entry) => entry._id === id)?.status, "pending");
  await read(await request("/api/appointments", { cookie: allCookies }), 400);
  await read(await request("/api/appointments?scope=admin", { cookie: doctorCookie }), 401);
  const adminAppointments = await read(await request("/api/appointments?scope=admin", {
    cookie: allCookies,
  }), 200);
  assert.equal(adminAppointments.some((entry) => entry._id === id), true);
  for (const status of ["approved", "completed"]) {
    const scope = status === "approved" ? "admin" : "doctor";
    const change = await read(await request(`/api/appointments?scope=${scope}`, {
      method: "PATCH", cookie: allCookies, body: { id, status },
    }), 200);
    assert.equal(change.appointment.status, status);
  }

  const review = await read(await request("/api/appointments?scope=patient", {
    method: "PATCH", cookie: allCookies, body: { id, rating: 5, review: "Synthetic review" },
  }), 200);
  assert.equal(review.appointment.rating, 5);
  const stats = await read(await request("/api/admin/stats", { cookie: adminCookie }), 200);
  assert.equal(stats.appointments, 1);
  assert.equal(stats.patients, 1);
  assert.equal(stats.doctors, 1);

  for (const [path, cookie] of [
    ["/my-appointments", patientCookie],
    ["/doctor/dashboard", doctorCookie],
    ["/admin/dashboard", adminCookie],
  ]) {
    const response = await request(path, { cookie });
    assert.equal(response.status, 200);
    await response.body?.cancel();
  }
}, { timeout: 60000 });
