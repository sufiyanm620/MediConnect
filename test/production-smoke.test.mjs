import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { get } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import jwt from "jsonwebtoken";
import { after, before, test } from "node:test";

const project = fileURLToPath(new URL("../", import.meta.url));
const host = "127.0.0.1";
const patient = { name: "Smoke Patient", email: "patient@example.test", password: "test-patient-password" };
const doctor = { name: "Smoke Doctor", email: "doctor@example.test", password: "test-doctor-password" };
const admin = { email: "admin@example.test", password: "test-admin-password" };
const testSecret = "mediconnect-isolated-smoke-test-only";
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
    AUTH_SECRET: testSecret,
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

function request(path, { method = "GET", body, cookie, origin = baseUrl, authorization } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (authorization) headers.authorization = authorization;
  if (method !== "GET" && origin) headers.origin = origin;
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
  const payload = await read(response, 200);
  assert.equal("token" in payload, false);
  const session = response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${expectedCookie}=`));
  assert.ok(session, `The server must set the ${expectedCookie} cookie`);
  assert.match(session.slice(session.indexOf(";")), /HttpOnly/i);
  assert.match(session.slice(session.indexOf(";")), /Secure/i);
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

test("booking redirects retain the browser origin and ignore forwarded hosts", async () => {
  const port = new URL(baseUrl).port;
  const booking = "/doctors/smoke-doctor/book?from=directory&from=search";
  const origins = [
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    "https://booking.example.test",
    "https://clinic.example.test:8443",
  ];

  for (const origin of origins) {
    const target = new URL(origin);
    const response = await new Promise((resolve, reject) => {
      const request = get(new URL(booking, baseUrl), {
        headers: {
          host: target.host,
          "x-forwarded-host": "untrusted.example.test:7443",
          "x-forwarded-proto": target.protocol.slice(0, -1),
          forwarded: "host=untrusted.example.test;proto=http",
        },
        timeout: 5000,
      }, (res) => {
        res.resume();
        resolve(res);
      });
      request.on("error", reject);
      request.on("timeout", () => request.destroy(new Error("Booking redirect timed out")));
    });
    assert.equal(response.statusCode, 307, origin);
    assert.match(response.headers.location || "", /^\/login\?/);
    const destination = new URL(response.headers.location, origin);
    assert.equal(destination.origin, origin);
    assert.equal(destination.searchParams.get("next"), booking);
    assert.match(response.headers["cache-control"] || "", /no-store/);
  }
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
  for (const role of ["patient", "doctor", "admin"]) {
    const session = await read(await request(`/api/auth/session?role=${role}`, { cookie: allCookies }), 200);
    assert.deepEqual(session, { role });
  }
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

  const expired = jwt.sign({ role: "admin", email: admin.email }, testSecret, { expiresIn: -1 });
  const invalidAlgorithm = jwt.sign({ role: "admin", email: admin.email }, testSecret, {
    algorithm: "HS384", expiresIn: 60,
  });
  const noExpiry = jwt.sign({ role: "admin", email: admin.email }, testSecret);
  for (const invalid of [expired, invalidAlgorithm, noExpiry]) {
    const cookie = [patientCookie, doctorCookie, `adminToken=${invalid}`].join("; ");
    await read(await request("/api/appointments?scope=admin", { cookie }), 401);
    assert.deepEqual(await read(await request("/api/auth/session?role=admin", { cookie }), 200), { role: null });
    assert.equal((await request("/admin/dashboard", { cookie })).status, 307);
  }
  const authorization = `Bearer ${adminCookie.slice(adminCookie.indexOf("=") + 1)}`;
  await read(await request("/api/appointments?scope=admin", { authorization }), 200);
  await read(await request("/api/appointments?scope=admin", { authorization, cookie: allCookies }), 401);
  for (const origin of ["https://outside.example.test", null]) {
    await read(await request("/api/appointments?scope=admin", {
      method: "PATCH", cookie: allCookies, origin, body: { id, status: "cancelled" },
    }), 403);
  }

  for (const [path, cookie] of [
    ["/my-appointments", patientCookie],
    ["/doctor/dashboard", doctorCookie],
    ["/admin/dashboard", adminCookie],
  ]) {
    const response = await request(path, { cookie });
    assert.equal(response.status, 200);
    await response.body?.cancel();
  }

  const logoutRoutes = { patient: "/api/users", doctor: "/api/doctors/login", admin: "/api/admin/login" };
  for (const [role, path] of Object.entries(logoutRoutes)) {
    const logout = await request(path, { method: "DELETE", cookie: allCookies });
    await read(logout, 200);
    const cleared = logout.headers.getSetCookie();
    assert.equal(cleared.length, 1);
    assert.ok(cleared[0].startsWith(`${role}Token=;`));
    assert.match(cleared[0], /Max-Age=0/i);
    const remaining = allCookies.split("; ").filter((cookie) => !cookie.startsWith(`${role}Token=`)).join("; ");
    assert.deepEqual(await read(await request(`/api/auth/session?role=${role}`, { cookie: remaining }), 200), { role: null });
    const otherRole = role === "doctor" ? "admin" : "doctor";
    assert.deepEqual(await read(await request(`/api/auth/session?role=${otherRole}`, { cookie: remaining }), 200), { role: otherRole });
  }
}, { timeout: 60000 });

test("patient login routes share a rate limit without blocking a different patient", async () => {
  const account = { email: "throttled@example.test", password: "synthetic-password" };
  for (let i = 0; i < 10; i += 1) {
    await read(await request("/api/auth/login", { method: "POST", body: account }), 401);
  }
  const response = await request("/api/users", { method: "PUT", body: account });
  await read(response, 429);
  assert.ok(Number(response.headers.get("retry-after")) > 0);
  await signIn("/api/users", patient, "patientToken", "PUT");
});
