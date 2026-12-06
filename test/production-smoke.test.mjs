import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { get } from "node:http";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { MongoClient, ObjectId } from "mongodb";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { doctorResponse, doctorStateFields, publicDoctorFields } from "../lib/response-fields.js";
import { patientOwnershipFilter } from "../lib/appointment-ownership.js";
import { slotKeyIndex } from "../lib/booking-slot.js";
import { after, before, test } from "node:test";

import { admin, doctor, patient, host, freePort, start, stop, waitFor, localStack, requestTo, read, signIn as login } from "./local-stack.mjs";

const project = fileURLToPath(new URL("../", import.meta.url));
let stack;
let sandbox;
let app;
let baseUrl;
let secondApp;
let secondUrl;
let databaseUri;
let serverEnvironment;
let testSecret;

before(async () => {
  stack = await localStack();
  ({ sandbox, uri: databaseUri, env: serverEnvironment } = stack);
  [{ url: baseUrl, process: app }, { url: secondUrl, process: secondApp }] = stack.apps;
  testSecret = stack.env.AUTH_SECRET;
}, { timeout: 60000 });
after(() => stack?.close());

function request(path, { base = baseUrl, ...options } = {}) {
  return requestTo(base, path, options);
}
const signIn = (...args) => login(request, ...args);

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
  const client = new MongoClient(databaseUri, { directConnection: true });
  const slug = "smoke-doctor";
  let created;
  try {
    const { insertedId } = await client.db().collection("doctors").insertOne({
      ...doctor, slug, password: await bcrypt.hash(doctor.password, 10), specialization: "General physician",
      availability: "Available", fees: "$50", image: "/doctor.png",
    });
    created = { _id: insertedId.toHexString(), slug };
  } finally {
    await client.close();
  }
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
  assert.equal(profile.verification, "unrecorded");
  assert.equal(profile.canBook, true);
  const legacyToken = jwt.sign({ role: "doctor", id: created._id, email: doctor.email }, testSecret, { expiresIn: "1h" });
  await read(await request("/api/doctors/me", { cookie: `doctorToken=${legacyToken}` }), 401);
  const doctorSession = await read(await request("/api/doctors/me", { cookie: doctorCookie }), 200);
  assert.equal(doctorSession.verification, "unrecorded");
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
  const privateHistory = await read(await request("/api/appointments?scope=patient&tab=completed", { cookie: patientCookie }), 200);
  assert.equal(privateHistory.find((row) => row._id === id)?.review, "Synthetic review");
  const publicDetails = await read(await request(`/api/doctors/${slug}?details=1`), 200);
  assert.deepEqual(publicDetails.reviews, []);
  assert.equal(publicDetails.rating, profile.rating);
  assert.equal(JSON.stringify(publicDetails).includes("Synthetic review"), false);
  assert.equal(JSON.stringify(publicDetails).includes(patient.name), false);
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
    assert.match(response.headers.get("cache-control") || "", /private, no-store/);
    await response.body?.cancel();
  }

  const logoutRoutes = { patient: "/api/users", doctor: "/api/doctors/login", admin: "/api/admin/login" };
  let remaining = allCookies;
  for (const [role, path] of Object.entries(logoutRoutes)) {
    const logout = await request(path, { method: "DELETE", cookie: remaining });
    await read(logout, 200);
    const cleared = logout.headers.getSetCookie();
    assert.equal(cleared.length, 1);
    assert.ok(cleared[0].startsWith(`${role}Token=;`));
    assert.match(cleared[0], /Max-Age=0/i);
    remaining = remaining.split("; ").filter((cookie) => !cookie.startsWith(`${role}Token=`)).join("; ");
    assert.deepEqual(await read(await request(`/api/auth/session?role=${role}`, { cookie: allCookies }), 200), { role: null });
    for (const otherRole of Object.keys(logoutRoutes).filter((name) => remaining.includes(`${name}Token=`))) {
      assert.deepEqual(await read(await request(`/api/auth/session?role=${otherRole}`, { cookie: remaining }), 200), { role: otherRole });
    }
  }
}, { timeout: 60000 });

test("patient login routes share a rate limit without blocking a different patient", async () => {
  const account = { email: "throttled@example.test", password: "synthetic-password" };
  const responses = await Promise.all(Array.from({ length: 12 }, (_, i) => i % 2
    ? request("/api/users", { method: "PUT", body: account, base: secondUrl })
    : request("/api/auth/login", { method: "POST", body: account })
  ));
  assert.deepEqual(responses.map((response) => response.status).sort(), [
    ...Array(10).fill(401), 429, 429,
  ]);
  for (const limited of responses.filter((response) => response.status === 429)) {
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
  }
  await signIn("/api/users", patient, "patientToken", "PUT");
});

test("appointment ownership and response fields are isolated across accounts", async () => {
  const patientCookie = await signIn("/api/users", patient, "patientToken", "PUT");
  const doctorCookie = await signIn("/api/doctors/login", doctor, "doctorToken");
  const adminCookie = await signIn("/api/admin/login", admin, "adminToken");
  const allCookies = [patientCookie, doctorCookie, adminCookie].join("; ");
  const otherPatient = { ...patient, name: "Second Patient", email: "second-patient@example.test" };
  const otherDoctor = { ...doctor, name: "Second Doctor", email: "second-doctor@example.test" };
  await read(await request("/api/users", { method: "POST", body: otherPatient }), 201);
  const otherPatientCookie = await signIn("/api/users", otherPatient, "patientToken", "PUT");
  const { doctor: otherDoctorProfile } = await read(await request("/api/doctors", {
    method: "POST", cookie: adminCookie,
    body: { ...otherDoctor, specialization: "Dermatologist", fees: "$50", address: ["Private address"] },
  }), 201);
  assert.equal(otherDoctorProfile.verification, "pending");
  await read(await request(`/api/doctors/${otherDoctorProfile._id}`, {
    method: "PATCH", cookie: adminCookie, body: { action: "verify", reason: "Synthetic approval" },
  }), 200);
  const otherDoctorCookie = await signIn("/api/doctors/login", otherDoctor, "doctorToken");
  const { id: otherId } = await read(await request("/api/appointments?scope=patient", {
    method: "POST", cookie: otherPatientCookie,
    body: {
      doctor: otherDoctor.name, doctorId: otherDoctorProfile._id,
      date: new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10),
      time: "09:00 AM", symptoms: "Private synthetic appointment details",
    },
  }), 201);

  const profile = await read(await request("/api/profile", {
    method: "PATCH", cookie: patientCookie, body: { medicalHistory: "Private synthetic history" },
  }), 200);
  assert.equal(profile.profile.medicalHistory, "Private synthetic history");
  const secondProfile = await read(await request("/api/profile", { cookie: otherPatientCookie }), 200);
  const localClient = new MongoClient(databaseUri, { directConnection: true });
  let legacyId;
  let ambiguousId;
  try {
    const collection = localClient.db().collection("appointments");
    const fixture = {
      doctorId: otherDoctorProfile._id, doctor: otherDoctor.name, email: patient.email,
      name: "Legacy patient snapshot", date: "2027-01-01", time: "11:00 AM", status: "pending",
    };
    const { insertedIds } = await collection.insertMany([
      { ...fixture, userId: profile.profile._id },
      { ...fixture, patientId: profile.profile._id, userId: secondProfile._id },
      { ...fixture },
    ]);
    legacyId = String(insertedIds[0]);
    ambiguousId = String(insertedIds[1]);
  } finally {
    await localClient.close();
  }

  const mixedPatientResponse = await request("/api/appointments?scope=patient", { cookie: allCookies });
  assert.match(mixedPatientResponse.headers.get("cache-control") || "", /no-store/i);
  const patientRows = await read(mixedPatientResponse, 200);
  assert.equal(patientRows.some((row) => row._id === otherId), false);
  assert.equal(patientRows.some((row) => row._id === ambiguousId), false);
  assert.equal(patientRows.some((row) => row._id === legacyId), true);
  const doctorRows = await read(await request("/api/appointments?scope=doctor", { cookie: allCookies }), 200);
  assert.equal(doctorRows.some((row) => row._id === otherId), false);
  for (const [scope, cookie, id] of [
    ["patient", patientCookie, otherId],
    ["patient", patientCookie, ambiguousId],
    ["patient", otherPatientCookie, ambiguousId],
    ["doctor", doctorCookie, otherId],
  ]) {
    await read(await request(`/api/appointments?scope=${scope}`, {
      method: "PATCH", cookie, body: { id, status: "cancelled" },
    }), 404);
  }
  const allowed = await read(await request("/api/appointments?scope=doctor", {
    cookie: otherDoctorCookie,
  }), 200);
  assert.equal(allowed.some((row) => row._id === otherId), true);
  assert.ok(allowed.every((row) => !("symptoms" in row) && !("bookingSlotKey" in row)));

  const adminRows = await read(await request("/api/appointments?scope=admin", { cookie: allCookies }), 200);
  assert.equal(adminRows.some((row) => row._id === otherId), true);
  assert.ok(adminRows.every((row) => !("symptoms" in row) && !("email" in row)));
  const users = await read(await request("/api/users", { cookie: allCookies }), 200);
  assert.ok(users.every((row) => !("medicalHistory" in row) && !("password" in row)));
  const doctorPublic = await read(await request(`/api/doctors/${otherDoctorProfile.slug}`), 200);
  for (const field of ["email", "address", "password"]) assert.equal(field in doctorPublic, false);
  const reviews = await read(await request(`/api/appointments?reviewsDoctor=${encodeURIComponent(doctor.name)}`), 200);
  assert.deepEqual(reviews, []);
  await read(await request("/api/admin/seed"), 401);

  const { stdout } = await promisify(execFile)(process.execPath, ["scripts/report-appointment-ownership.mjs"], {
    cwd: project, env: { OWNERSHIP_AUDIT_URI: databaseUri }, timeout: 10000,
  });
  const report = JSON.parse(stdout);
  assert.equal(report.total, 5);
  assert.equal(report.flagged, 2);
  assert.deepEqual(report.counts, { conflictingPatientIds: 1, missingOrInvalidPatientId: 1 });
});

test("MongoDB serializes identical bookings and competing status transitions", async () => {
  const patientCookie = await signIn("/api/users", patient, "patientToken", "PUT");
  const doctorCookie = await signIn("/api/doctors/login", doctor, "doctorToken");
  const adminCookie = await signIn("/api/admin/login", admin, "adminToken");
  const profile = await read(await request("/api/doctors/smoke-doctor"), 200);
  const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const slot = `${profile._id}:${date}:09:00 AM`;
  const appointment = { doctor: doctor.name, doctorId: profile._id, date, time: "09:00 AM", symptoms: "Synthetic race test", fees: "$0.01" };
  const book = () => request("/api/appointments?scope=patient", {
    method: "POST", cookie: patientCookie, body: appointment,
  });
  const transition = (id, status, expectedStatus, role = "doctor") =>
    request(`/api/appointments?scope=${role}`, {
      method: "PATCH", cookie: role === "doctor" ? doctorCookie : patientCookie,
      body: { id, status, expectedStatus },
    });
  const client = new MongoClient(databaseUri, { directConnection: true });
  try {
    const collection = client.db().collection("appointments");
    const results = await Promise.all(Array.from({ length: 8 }, book));
    assert.deepEqual(results.map((response) => response.status).sort(), [201, ...Array(7).fill(409)]);
    const { id } = await results.find(({ status }) => status === 201).json();
    const pending = await collection.findOne({ bookingSlotKey: slot });
    assert.equal(String(pending._id), id);
    assert.equal(pending.status, "pending");
    assert.equal(pending.fees, profile.fees);

    const competing = await Promise.all([
      transition(id, "approved", "pending"),
      transition(id, "rejected", "pending"),
    ]);
    assert.deepEqual(competing.map((response) => response.status).sort(), [200, 409]);
    const afterRace = await collection.findOne({ _id: pending._id });
    if (afterRace.status === "approved") {
      assert.equal(afterRace.bookingSlotKey, slot);
      await read(await transition(id, "cancelled", "pending", "patient"), 409);
      await read(await transition(id, "cancelled", "approved", "patient"), 200);
    } else {
      assert.equal(afterRace.status, "rejected");
    }
    assert.equal("bookingSlotKey" in await collection.findOne({ _id: pending._id }), false);
    const again = await read(await book(), 201);
    await read(await transition(again.id, "rejected", "pending"), 200);
    assert.equal(await collection.countDocuments({ bookingSlotKey: slot }), 0);
    const final = await read(await book(), 201);
    await read(await transition(final.id, "completed", "pending"), 409);
    await read(await request("/api/appointments?scope=admin", {
      method: "DELETE", cookie: adminCookie, body: { id: final.id },
    }), 200);
    assert.equal(await collection.countDocuments({ bookingSlotKey: slot }), 0);
    assert.equal(await collection.countDocuments({ doctorId: profile._id, date }), 3);
    const history = await read(await request("/api/appointments?scope=patient", { cookie: patientCookie }), 200);
    assert.equal(history.find((row) => row._id === final.id)?.status, "cancelled");
  } finally {
    await client.close();
  }
});

test("booking rejects invalid calendar dates, elapsed slots, and malformed schedules", async () => {
  const patientCookie = await signIn("/api/users", patient, "patientToken", "PUT");
  const adminCookie = await signIn("/api/admin/login", admin, "adminToken");
  const profile = await read(await request("/api/doctors/smoke-doctor"), 200);
  const client = new MongoClient(databaseUri, { directConnection: true });
  const change = (availabilityTimings) => request(`/api/doctors/${profile._id}`, {
    method: "PATCH", cookie: adminCookie, body: { availabilityTimings },
  });
  const book = (date, time) => request("/api/appointments?scope=patient", {
    method: "POST", cookie: patientCookie,
    body: { doctor: doctor.name, doctorId: profile._id, date, time, symptoms: "Synthetic validation" },
  });
  try {
    const availability = await read(await request(`/api/appointments?scope=patient&slotDoctor=${profile._id}`, {
      cookie: patientCookie,
    }), 200);
    const future = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
    await read(await book("2099-02-31", "09:00 AM"), 400);
    await read(await book("2000-01-01", "09:00 AM"), 400);
    await read(await book(future, "09:65 AM"), 400);
    await read(await change("25:00 - 27:00"), 400);
    await read(await change("00:00 - 23:59"), 200);
    await read(await book(availability.clinicDate, "12:00 AM"), 400);
    await client.db().collection("doctors").updateOne({ slug: "smoke-doctor" }, { $set: { availabilityTimings: "legacy-invalid" } });
    await read(await book(future, "09:00 AM"), 409);
  } finally {
    await client.db().collection("doctors").updateOne(
      { slug: "smoke-doctor" }, { $set: { availabilityTimings: profile.availabilityTimings } }
    );
    await client.close();
  }
});

test("slot audits preserve history and bounded backfill can rerun safely", async () => {
  const target = new URL(databaseUri);
  target.pathname = "/mediconnect_audit_slots";
  const client = new MongoClient(target.href, { directConnection: true });
  const run = (args = []) => promisify(execFile)(process.execPath, [
    "scripts/migrate-appointment-booking-slot-keys.mjs", ...args,
  ], { cwd: project, env: { BOOKING_AUDIT_URI: target.href }, timeout: 10000 });
  const report = async (args) => JSON.parse((await run(args)).stdout);
  const docs = () => client.db().collection("appointments").find().sort({ _id: 1 }).toArray();
  const fixture = {
    patientId: "000000000000000000000001", userId: "000000000000000000000001",
    doctorId: "000000000000000000000002", date: "2028-01-01",
    fees: "INR 400", time: "13:00", status: "pending",
  };
  try {
    const collection = client.db().collection("appointments");
    await collection.insertMany([
      { ...fixture }, { ...fixture, time: "13:30" }, { ...fixture, status: "cancelled" },
    ]);
    const original = await docs();
    const before = await report();
    assert.equal(before.mode, "dry-run");
    assert.equal(before.records, 3);
    assert.equal(before.needsBackfill, 2);
    assert.equal(before.indexVerified, false);
    assert.deepEqual(await docs(), original);

    const first = await report(["--apply", "--limit=1"]);
    assert.equal(first.updated, 1);
    assert.equal(first.indexVerified, true);
    const second = await report(["--apply"]);
    assert.equal(second.updated, 1);
    assert.equal((await report(["--apply"])).updated, 0);
    const after = await docs();
    assert.deepEqual(after.map(({ bookingSlotKey, ...row }) => {
      if (row.status === "pending") assert.match(bookingSlotKey, /:01:(?:00|30) PM$/);
      else assert.equal(bookingSlotKey, undefined);
      return row;
    }), original);
    const slotIndex = (await collection.listIndexes().toArray()).find(({ name }) => name === "bookingSlotKey_1");
    assert.equal(slotIndex.unique, true);
    assert.deepEqual(slotIndex.key, { bookingSlotKey: 1 });
    assert.deepEqual(slotIndex.partialFilterExpression, { bookingSlotKey: { $exists: true } });

    await collection.insertMany([
      { ...fixture, time: "01:00 PM" },
      { ...fixture, date: "2028-02-31", userId: "000000000000000000000003" },
    ]);
    const problematic = await docs();
    const flagged = await report();
    assert.equal(flagged.records, 5);
    assert.equal(flagged.duplicateSlots, 1);
    assert.equal(flagged.malformed, 1);
    assert.equal(flagged.ambiguousOwnership, 1);
    await assert.rejects(run(["--apply"]), (error) => {
      assert.equal(JSON.parse(error.stdout).updated, 0);
      return error.code === 1;
    });
    assert.deepEqual(await docs(), problematic);
  } finally {
    await client.close();
  }
});

test("admin logout revokes copied credentials across app instances", async () => {
  const revoked = await signIn("/api/admin/login", admin, "adminToken");
  const unaffected = await signIn("/api/admin/login", admin, "adminToken");
  const authorization = `Bearer ${revoked.slice(revoked.indexOf("=") + 1)}`;
  await read(await request("/api/admin/stats", { cookie: revoked, base: secondUrl }), 200);
  await read(await request("/api/admin/login", { method: "DELETE", cookie: revoked }), 200);
  await read(await request("/api/admin/stats", { cookie: revoked, base: secondUrl }), 401);
  await read(await request("/api/appointments?scope=admin", { authorization, base: secondUrl }), 401);
  await read(await request("/api/doctors", {
    method: "PATCH", cookie: revoked, base: secondUrl, body: { availability: "Unavailable" },
  }), 401);
  assert.equal((await request("/admin/dashboard", { cookie: revoked, base: secondUrl })).status, 307);
  assert.deepEqual(await read(await request("/api/auth/session?role=admin", {
    cookie: revoked, base: secondUrl,
  }), 200), { role: null });
  await read(await request("/api/admin/stats", { cookie: unaffected, base: secondUrl }), 200);
});

test("doctor lifecycle restricts discovery, profiles, bookings and administration", async () => {
  const patientCookie = await signIn("/api/users", patient, "patientToken", "PUT");
  const adminCookie = await signIn("/api/admin/login", admin, "adminToken");
  const pending = { ...doctor, name: "Lifecycle Doctor", email: "lifecycle-doctor@example.test", specialization: "Dermatologist" };
  const signup = await request("/api/doctors/signup", {
    method: "POST", body: { ...pending, verificationStatus: "verified", accountStatus: "active" },
  });
  const { doctor: created } = await read(signup, 201);
  const oldCookie = signup.headers.getSetCookie().find((entry) => entry.startsWith("doctorToken=")).split(";", 1)[0];
  const publicPath = "/api/doctors/lifecycle-doctor";
  const resource = `/api/doctors/${created._id}`;
  const privatePath = "/api/doctors/me";
  const date = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
  const book = (time, base = baseUrl) => request("/api/appointments?scope=patient", {
    base, method: "POST", cookie: patientCookie,
    body: { doctor: pending.name, doctorId: created._id, date, time, symptoms: "Synthetic lifecycle appointment" },
  });
  const change = (action, cookie = adminCookie, base = baseUrl) => request(resource, {
    base, method: "PATCH", cookie, body: { action, reason: `Synthetic data: ${action}` },
  });
  const updateProfile = (body, cookie = oldCookie) => request(privatePath, { method: "PATCH", cookie, body });
  const listing = async () => (await read(await request("/api/admin/doctors", { cookie: adminCookie }), 200))
    .find((entry) => entry._id === created._id);
  const directory = async () => (await read(await request("/api/doctors"), 200))
    .some((entry) => entry._id === created._id);

  await read(await request("/api/admin/doctors", { cookie: oldCookie }), 401);
  await read(await request("/api/admin/doctors"), 401);
  assert.equal(await directory(), false);
  await read(await request(publicPath), 404);
  const pendingCard = await listing();
  assert.equal(pendingCard.verification, "pending");
  assert.equal(pendingCard.account, "active");
  assert.equal(pendingCard.canBook, false);
  for (const key of ["password", "address", "email", "bookingFence", "sessionVersion"]) assert.ok(!(key in pendingCard));
  await signIn("/api/doctors/login", pending, "doctorToken");
  assert.equal((await read(await request(privatePath, { cookie: oldCookie }), 200)).verification, "pending");
  const dashboard = await request("/doctors/dashboard", { cookie: oldCookie });
  assert.equal(dashboard.status, 307);
  assert.equal(new URL(dashboard.headers.get("location"), baseUrl).pathname, "/doctors/profile");
  assert.equal((await request("/doctor/profile", { cookie: oldCookie })).status, 200);
  await read(await request("/api/appointments?scope=doctor", { cookie: oldCookie }), 401);
  await read(await book("09:00 AM"), 409);
  await read(await updateProfile({ verificationStatus: "verified", accountStatus: "active", sessionVersion: 5 }), 403);
  const ownUpdate = await read(await updateProfile({ focus: "Synthetic profile completed", verification: "verified" }), 200);
  assert.equal(ownUpdate.doctor.focus, "Synthetic profile completed");
  assert.equal(ownUpdate.doctor.verification, "pending");
  for (const action of ["verify", "suspend", "reinstate", "archive"]) {
    await read(await change(action, oldCookie), 401);
    await read(await change(action, patientCookie), 401);
  }
  await read(await request(resource, { method: "PATCH", cookie: adminCookie, body: { action: "verify" } }), 400);
  await read(await request(resource, {
    method: "PATCH", cookie: adminCookie, origin: "https://outside.example.test", body: { action: "verify", reason: "Synthetic origin test" },
  }), 403);

  const verified = await read(await change("verify"), 200);
  assert.equal(verified.doctor.verification, "verified");
  assert.equal(verified.doctor.canBook, true);
  assert.equal(await directory(), true);
  assert.equal((await read(await request(publicPath), 200)).verification, "verified");
  await read(await request("/api/doctors", {
    method: "PATCH", cookie: adminCookie, body: { id: created._id, availability: "Unavailable" },
  }), 200);
  assert.equal((await read(await request(publicPath), 200)).canBook, false);
  assert.equal((await listing()).availability, "Unavailable");
  await read(await book("09:00 AM"), 409);
  await read(await updateProfile({ availability: "Available" }), 200);
  const { id } = await read(await book("09:00 AM"), 201);

  const client = new MongoClient(databaseUri, { directConnection: true });
  let changes;
  try {
    const appointments = client.db().collection("appointments");
    const actions = client.db().collection("doctor_account_actions");
    const oid = new ObjectId(created._id);
    const original = await appointments.findOne({ _id: new ObjectId(id) });
    const possible = await appointments.insertOne({ doctor: pending.name, status: "approved", date, time: "03:00 PM" });
    const archived = await appointments.insertOne({ doctorId: created._id, status: "cancelled", date, archivedAt: new Date() });
    const { operationTime } = await client.db().command({ ping: 1 });
    const raceTimes = ["09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM"];
    changes = client.db().watch([{ $match: { operationType: "insert", $or: [
      { "ns.coll": "appointments", "fullDocument.doctorId": created._id, "fullDocument.appointmentTime": { $in: raceTimes } },
      { "ns.coll": "doctor_account_actions", "fullDocument.doctorId": oid, "fullDocument.action": "suspend" },
    ] } }], { startAtOperationTime: operationTime, maxAwaitTimeMS: 250 });

    const [suspendedResponse, ...competing] = await Promise.all([
      change("suspend", adminCookie, secondUrl),
      ...raceTimes.map((time) => book(time)),
    ]);
    const suspended = await read(suspendedResponse, 200);
    assert.equal(suspended.doctor.account, "suspended");
    assert.equal(suspended.doctor.verification, "verified");
    assert.equal(suspended.doctor.availability, "Available");
    assert.ok(competing.every((response) => [201, 409].includes(response.status)));
    const expectedChanges = competing.filter(({ status }) => status === 201).length + 1;
    const observed = [];
    for (let i = 0; i < 40 && observed.length < expectedChanges; i += 1) {
      const event = await changes.tryNext();
      if (event) observed.push(event.ns.coll);
    }
    assert.deepEqual(observed, [...Array(expectedChanges - 1).fill("appointments"), "doctor_account_actions"]);

    await read(await book("11:30 AM", secondUrl), 409);
    await read(await request("/api/doctors/login", { method: "POST", body: pending }), 401);
    await read(await request(privatePath, { cookie: oldCookie }), 401);
    await read(await updateProfile({ focus: "Suspended session attempted a write" }), 401);
    assert.equal((await request("/doctor/profile", { cookie: oldCookie })).status, 307);
    assert.deepEqual(await read(await request("/api/auth/session?role=doctor", { cookie: oldCookie, base: secondUrl }), 200), { role: null });
    const authorization = `Bearer ${oldCookie.split("=")[1]}`;
    await read(await request("/api/appointments?scope=doctor", { authorization, base: secondUrl }), 401);
    await read(await request("/api/appointments?scope=doctor", {
      method: "PATCH", authorization, base: secondUrl, body: { id, status: "approved" },
    }), 401);
    await read(await request(publicPath), 404);
    assert.equal(await directory(), false);
    assert.equal((await listing()).account, "suspended");
    const matched = await read(await request(`/api/appointments?scope=admin&doctorId=${created._id}`, { cookie: adminCookie }), 200);
    assert.ok(matched.some((entry) => entry._id === id && entry.status === "pending" && !entry.legacyDoctorMatch));
    assert.ok(matched.some((entry) => entry._id === possible.insertedId.toHexString() && entry.legacyDoctorMatch));
    assert.ok(matched.some((entry) => entry._id === archived.insertedId.toHexString() && entry.archived));
    assert.deepEqual(await appointments.findOne({ _id: original._id }), original);

    await read(await change("reinstate"), 200);
    await read(await request(privatePath, { cookie: oldCookie }), 401);
    const newCookie = await signIn("/api/doctors/login", pending, "doctorToken");
    await read(await request(privatePath, { cookie: newCookie }), 200);
    await read(await request(resource, { method: "DELETE", cookie: adminCookie }), 200);
    assert.equal((await listing()).account, "archived");
    await read(await request(privatePath, { cookie: newCookie }), 401);
    await read(await book("11:30 AM"), 409);
    assert.deepEqual(await appointments.findOne({ _id: original._id }), original);
    const history = await actions.find({ doctorId: oid }).toArray();
    assert.deepEqual(history.map(({ action }) => action).sort(), ["archive", "availability", "reinstate", "suspend", "verify"]);
    assert.ok(history.every(({ administrator, reason, timestamp }) => administrator === admin.email && reason && timestamp instanceof Date));
    const audit = Object.fromEntries(history.map((entry) => [entry.action, entry]));
    assert.equal(audit.verify.reason, "Synthetic data: verify");
    assert.equal(audit.verify.previousState.verification, "pending");
    assert.equal(audit.verify.newState.verification, "verified");
    assert.deepEqual(audit.suspend.previousState, { account: "active", verification: "verified", availability: "Available" });
    assert.deepEqual(audit.suspend.newState, { ...audit.suspend.previousState, account: "suspended" });
  } finally {
    await changes?.close();
    await client.close();
  }
});

test("bounded pages are stable and dashboard totals cover every matching appointment", async (t) => {
  const client = new MongoClient(databaseUri, { directConnection: true });
  try {
    const db = client.db();
    const tie = new Date("2024-01-02T00:00:00.000Z");
    const seed = Array.from({ length: 300 }, (_, index) => ({
      name: `Dr. Synthetic Page ${index}`, slug: `synthetic-page-${index}`, specialization: "Synthetic Specialty",
      fees: `INR ${10 + index}`, image: index === 0 ? "/imagegroup.avif" : "/doctor.png",
      ...(index < 298 && { createdAt: tie }), ...(index === 299 && { verificationStatus: "pending" }),
    }));
    await db.collection("doctors").insertMany(seed);
    const filter = "limit=17&q=DR.+synthetic+page&specialty=Synthetic+Specialty";
    const directory = `/api/doctors?${filter}`;
    const allIds = new Set();
    let firstBytes;
    let cursor;
    let iterations = 0;
    do {
      const response = await request(`${directory}${cursor ? `&after=${encodeURIComponent(cursor)}` : ""}`);
      assert.equal(response.status, 200);
      const payload = await response.text();
      firstBytes ??= Buffer.byteLength(payload);
      const page = JSON.parse(payload);
      assert.ok(page.length <= 17);
      for (const row of page) {
        assert.equal(row.specialization, "Synthetic Specialty");
        assert.ok(!allIds.has(row._id));
        allIds.add(row._id);
      }
      cursor = response.headers.get("x-next-cursor");
      assert.ok(++iterations <= 20);
    } while (cursor);
    assert.equal(allIds.size, 299);
    const oldRows = await db.collection("doctors").find({
      specialization: "Synthetic Specialty", verificationStatus: { $exists: false },
    }).project(Object.fromEntries([...publicDoctorFields, ...doctorStateFields].map((key) => [key, 1])))
      .sort({ createdAt: -1, name: 1 }).toArray();
    const oldBytes = Buffer.byteLength(JSON.stringify(oldRows.map((row) => doctorResponse(row))));
    t.diagnostic(`directory JSON bytes (uncompressed; prior serialization of same matching rows): ${oldBytes} -> ${firstBytes}`);
    assert.ok(firstBytes < oldBytes / 5);
    const sorted = await request(`/api/doctors?${filter}&sort=fees`);
    const ordered = await read(sorted, 200);
    assert.equal(ordered[0].fees, "INR 10");
    const feeCursor = sorted.headers.get("x-next-cursor");
    assert.equal((await read(await request(`/api/doctors?${filter}&sort=fees&after=${feeCursor}`), 200))[0].fees, "INR 27");
    await read(await request(`/api/doctors?${filter}&sort=experience&after=${feeCursor}`), 400);
    await read(await request("/api/doctors?limit=51"), 400);
    await read(await request("/api/admin/doctors?limit=2"), 401);
    await read(await request("/api/users?limit=2"), 401);
    for (const scope of ["patient", "doctor", "admin"]) await read(await request(`/api/appointments?scope=${scope}&limit=2`), 401);
    const p = { ...patient, email: "paging-patient@example.test" };
    await read(await request("/api/users", { method: "POST", body: p }), 201);
    const cookie = await signIn("/api/users", p, "patientToken", "PUT");
    const profile = await read(await request("/api/profile", { cookie }), 200);
    const doctorCookie = await signIn("/api/doctors/login", doctor, "doctorToken");
    const d = await read(await request("/api/doctors/me", { cookie: doctorCookie }), 200);
    const adminCookie = await signIn("/api/admin/login", admin, "adminToken");
    for (const path of ["/api/admin/doctors", "/api/users", "/api/appointments?scope=admin"]) {
      const response = await request(`${path}${path.includes("?") ? "&" : "?"}limit=1`, { cookie: adminCookie });
      assert.equal((await read(response, 200)).length, 1);
      assert.match(response.headers.get("cache-control"), /private, no-store/);
      assert.ok(response.headers.get("x-next-cursor"));
    }
    const before = await read(await request("/api/appointments?scope=doctor&view=dashboard", { cookie: doctorCookie }), 200);
    const byDoctor = { doctor: doctor.name, doctorId: d._id, status: "completed", email: p.email, name: p.name,
      date: "2024-01-04", time: "09:00 AM", fees: "INR 123.50", rating: 3, createdAt: tie };
    await db.collection("appointments").insertMany(Array.from({ length: 33 }, (_, index) => ({ ...byDoctor,
      ...(index === 32 ? { userId: profile._id } : { patientId: profile._id }),
      paymentStatus: index < 2 ? "paid" : "unpaid",
    })));
    await db.collection("appointments").insertOne({ ...byDoctor, doctorId: String(new ObjectId()),
      patientId: profile._id, userId: String(new ObjectId()), rating: 1 });
    const list = await request("/api/appointments?scope=patient&tab=completed&limit=2", { cookie });
    const first = await read(list, 200);
    assert.equal(first.length, 2);
    assert.ok(first.every((row) => row.rating === 3));
    const next = await read(await request(`/api/appointments?scope=patient&tab=completed&limit=2&after=${list.headers.get("x-next-cursor")}`, { cookie }), 200);
    assert.ok(next.every((row) => !first.some(({ _id }) => _id === row._id)));
    const patientStats = await read(await request("/api/appointments?scope=patient&view=dashboard", { cookie }), 200);
    assert.deepEqual(patientStats.metrics, { appointments: 33, completed: 33, upcoming: 0 });
    const after = await read(await request("/api/appointments?scope=doctor&view=dashboard", { cookie: doctorCookie }), 200);
    assert.equal(after.metrics.appointments, before.metrics.appointments + 33);
    assert.ok(after.metrics.billed.includes("INR 4,075.5"));
    assert.ok(after.metrics.collected.includes("INR 247"));
    const details = await read(await request("/api/doctors/smoke-doctor?details=1"), 200);
    assert.equal(details.rating, d.rating);
    assert.deepEqual(details.reviews, []);

    const bench = client.db("mediconnect_smoke_explain");
    const doctors = bench.collection("doctors");
    const appointments = bench.collection("appointments");
    const collectionOrder = { createdAt: -1, _id: -1 };
    await doctors.insertMany(Array.from({ length: 4000 }, (_, index) => ({
      availability: "Available", specialization: index % 10 === 0 ? "Cardiology" : "Dermatologist", name: `Doctor ${index}`, createdAt: tie,
    })));
    await appointments.insertMany(Array.from({ length: 6000 }, (_, index) => ({
      ...(index % 3 ? { patientId: String(index % 50) } : { userId: String(index % 50) }),
      doctorId: String(index % 40), status: "pending", createdAt: tie,
    })));
    await doctors.createIndex({ availability: 1 });
    await appointments.createIndex({ patientId: 1, createdAt: -1 });
    const card = { specialization: "Cardiology", availability: { $ne: "Blocked" } };
    const owned = patientOwnershipFilter("1");
    const report = async (cursor) => {
      const { executionStats: s } = await cursor.explain("executionStats");
      return { returned: s.nReturned, docs: s.totalDocsExamined, keys: s.totalKeysExamined, ms: s.executionTimeMillis };
    };
    const oldDoctor = await report(doctors.find(card).sort({ createdAt: -1, name: 1 }));
    const oldPatient = await report(appointments.find(owned).sort({ createdAt: -1 }));
    await doctors.createIndex({ specialization: 1, ...collectionOrder });
    await appointments.createIndex({ patientId: 1, ...collectionOrder });
    await appointments.createIndex({ userId: 1, ...collectionOrder });
    const newDoctor = await report(doctors.find(card).sort(collectionOrder).limit(26));
    const newPatient = await report(appointments.find(owned).sort(collectionOrder).limit(26));
    t.diagnostic(`explain doctors ${JSON.stringify(oldDoctor)} -> ${JSON.stringify(newDoctor)}`);
    t.diagnostic(`explain patient history ${JSON.stringify(oldPatient)} -> ${JSON.stringify(newPatient)}`);
    assert.ok(newDoctor.docs < oldDoctor.docs && newPatient.docs < oldPatient.docs);
  } finally {
    await client.close();
  }
});

test("mutation validation rejects unsafe shapes without changing protected fields", async () => {
  const email = "validation-patient@example.test";
  const account = { ...patient, email };
  const signup = await read(await request("/api/auth/signup", { method: "POST", body: account }), 201);
  assert.equal(signup.message, "User created successfully");
  await read(await request("/api/users", { method: "POST", body: account }), 409);
  const cookie = await signIn("/api/auth/login", account, "patientToken");
  for (const body of [[], { name: { $ne: null } }, { dob: "2000-02-31" }, { bloodGroup: "invented" },
    { medicalHistory: "x".repeat(70 * 1024) }]) {
    const response = await request("/api/profile", { method: "PATCH", cookie, body });
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.deepEqual(Object.keys(await read(response, 400)), ["error"]);
  }
  const update = await read(await request("/api/profile", { method: "PATCH", cookie, body: { phone: "5550100", email: "other@example.test", role: "admin" } }), 200);
  assert.equal(update.profile.email, email);
  assert.equal(update.profile.phone, "5550100");
  assert.ok(!("role" in update.profile));
  const id = String(new ObjectId());
  for (const body of [{ id, rating: 6 }, { id, rating: { $ne: null } }, { id, status: ["cancelled"] }]) {
    await read(await request("/api/appointments?scope=patient", { method: "PATCH", cookie, body }), 400);
  }
  for (const path of ["/api/auth/login", "/api/doctors/login", "/api/admin/login"]) {
    await read(await request(path, { method: "POST", body: { email: { $ne: null }, password: "synthetic" } }), 400);
  }
});

test("profile image uploads require the expected session and reject unsafe requests", async () => {
  const p = { ...patient, email: "image-patient@example.test" };
  await read(await request("/api/users", { method: "POST", body: p }), 201);
  const cookie = await signIn("/api/users", p, "patientToken", "PUT");
  const clinician = { ...doctor, email: "image-doctor@example.test", name: "Image Doctor" };
  const client = new MongoClient(databaseUri, { directConnection: true });
  try {
    const db = client.db();
    await db.collection("doctors").insertOne({
      name: clinician.name, email: clinician.email, password: await bcrypt.hash(clinician.password, 10), slug: "image-doctor",
    });
    await db.collection("users").updateOne({ email: p.email }, { $set: { image: "/imagegroup.avif" } });
  } finally { await client.close(); }
  const doctorCookie = await signIn("/api/doctors/login", clinician, "doctorToken");
  const path = "/api/profile/image?role=doctor";
  const patientPath = "/api/profile/image?role=patient";
  const post = (data, type, session, origin = baseUrl, url = path) => fetch(new URL(url, baseUrl), {
    method: "POST", body: data, headers: { "Content-Type": type, Origin: origin, ...(session && { Cookie: session }) },
  });
  await read(await post("not an image", "image/png"), 401);
  await read(await post("not an image", "image/png", cookie), 401);
  await read(await post("<svg/>", "image/svg+xml", doctorCookie), 415);
  await read(await post("not an image", "image/png", doctorCookie, "https://outside.example.test"), 403);
  await read(await post("not an image", "image/png", doctorCookie), 400);
  await read(await post(Buffer.alloc(3 * 1024 * 1024 + 1), "image/png", doctorCookie), 413);
  const valid = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#aabbcc" } }).png().toBuffer();
  const unavailable = await read(await post(valid, "image/png", doctorCookie), 503);
  assert.deepEqual(Object.keys(unavailable), ["error"]);
  const blocked = await post(valid, "image/png", cookie, baseUrl, patientPath);
  assert.match(blocked.headers.get("cache-control"), /private, no-store/i);
  await read(blocked, 403);
  await read(await post(valid, "image/png", doctorCookie, baseUrl, patientPath), 401);
  await read(await request("/api/profile", { method: "PATCH", cookie, body: { image: "javascript:void(0)" } }), 400);
  await read(await request("/api/profile", { method: "PATCH", cookie, body: { image: "https://images.example.test/synthetic.png" } }), 403);
  const kept = await read(await request("/api/profile", { method: "PATCH", cookie, body: { image: "/imagegroup.avif", phone: "5550108" } }), 200);
  assert.equal(kept.profile.image, "/imagegroup.avif");
  assert.equal(kept.profile.phone, "5550108");
  assert.equal((await read(await request("/api/profile", { cookie }), 200)).image, "/imagegroup.avif");
  assert.ok((await request("/imagegroup.avif")).ok);
});

test("readiness distinguishes missing indexes, standalone MongoDB and database outages", async () => {
  const live = "/api/health/live", ready = "/api/health/ready";
  const p = { ...patient, email: "readiness-patient@example.test" };
  await read(await request("/api/users", { method: "POST", body: p }), 201);
  const cookie = await signIn("/api/auth/login", p, "patientToken");
  const profile = await read(await request("/api/doctors/smoke-doctor"), 200);
  const healthy = await request(ready);
  assert.match(healthy.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await read(healthy, 200), {
    status: "ready", checks: { database: "ok", transactions: "ok", bookingIndex: "ok", authIndexes: "ok" },
  });
  const client = new MongoClient(databaseUri, { directConnection: true });
  try {
    const collection = client.db().collection("appointments");
    const original = await collection.countDocuments();
    await collection.dropIndex(slotKeyIndex.name);
    try {
      await read(await request("/api/appointments?scope=patient", { method: "POST", cookie, body: {
        doctor: profile.name, doctorId: profile._id, date: "2099-01-01", time: "09:00 AM", symptoms: "Synthetic readiness visit",
      } }), 503);
      assert.equal(await collection.countDocuments(), original);
      await delay(1100);
      assert.equal((await read(await request(ready), 503)).checks.bookingIndex, "missing");
      assert.deepEqual(await read(await request(live), 200), { status: "alive" });
    } finally {
      await collection.createIndex({ bookingSlotKey: 1 }, slotKeyIndex);
    }
    await delay(1100);
    await read(await request(ready), 200);
  } finally {
    await client.close();
  }

  const directory = join(sandbox, "standalone");
  await mkdir(directory);
  const port = await freePort();
  const isolatedURI = `mongodb://${host}:${port}/mediconnect_smoke_standalone?directConnection=true`;
  const env = { PATH: process.env.PATH, TMPDIR: sandbox };
  const standalone = start("mongod", ["--bind_ip", host, "--port", String(port), "--dbpath", directory, "--nounixsocket"], env);
  let server;
  try {
    await waitFor(standalone, "disposable standalone MongoDB", async () => {
      const statusClient = new MongoClient(isolatedURI, { serverSelectionTimeoutMS: 250 });
      try {
        return Number((await statusClient.db("admin").command({ serverStatus: 1 })).pid) === standalone.child.pid;
      } finally {
        await statusClient.close();
      }
    });
    const probe = new MongoClient(isolatedURI);
    try {
      await probe.db().collection("appointments").createIndex({ bookingSlotKey: 1 }, slotKeyIndex);
      for (const name of ["admin_sessions", "account_sessions", "auth_rate_limits"]) {
        await probe.db().collection(name).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      }
    } finally {
      await probe.close();
    }
    const serverPort = await freePort();
    const base = `http://${host}:${serverPort}`;
    server = start(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(serverPort)], {
      ...serverEnvironment, MONGODB_URI: isolatedURI, MONGODB_AUTO_INDEX: "false",
    });
    await waitFor(server, "local readiness fixture", async () => (await request(live, { base })).ok);
    assert.deepEqual((await read(await request(ready, { base }), 503)).checks,
      { database: "ok", transactions: "unsupported", bookingIndex: "ok", authIndexes: "ok" });
    const local = (path, options) => request(path, { ...options, base });
    await read(await local("/api/users", { method: "POST", body: p }), 201);
    const outageCookie = await login(local, "/api/auth/login", p, "patientToken");
    await read(await local("/api/profile", { cookie: outageCookie }), 200);
    await stop(standalone);
    await delay(1100);
    assert.equal((await read(await request(ready, { base }), 503)).checks.database, "unavailable");
    assert.deepEqual(await read(await request(live, { base }), 200), { status: "alive" });
    const blocked = await local("/api/profile", { cookie: outageCookie });
    assert.match(blocked.headers.get("cache-control"), /private, no-store/i);
    await read(blocked, 503);
    const logout = await local("/api/users", { method: "DELETE", cookie: outageCookie });
    assert.deepEqual(logout.headers.getSetCookie(), []);
    await read(logout, 503);
    const page = await local("/my-appointments", { cookie: outageCookie });
    assert.equal(page.status, 503);
    assert.match(page.headers.get("cache-control"), /private, no-store/i);
    await page.body?.cancel();
  } finally {
    await Promise.all([stop(server), stop(standalone)]);
  }

  const events = [app, secondApp].flatMap((process) => process.output.split("\n").flatMap((line) => {
    if (!line.startsWith("{")) return [];
    try { return [JSON.parse(line)]; } catch { return []; }
  }));
  for (const kind of ["auth_throttled", "booking_conflict", "booking_index_unavailable", "readiness_failed"]) {
    assert.ok(events.some(({ event }) => event === kind), `${kind} is logged`);
  }
  assert.ok(events.every((event) => Object.keys(event).every((key) => ["level", "event", "time", "role", "action"].includes(key))));
  const logs = JSON.stringify(events);
  for (const value of [p.email, doctor.email, testSecret, databaseUri, cookie, "Synthetic readiness visit"]) {
    assert.equal(logs.includes(value), false);
  }
});

test("booking trusts the live slot index even when a non-slot model index cannot initialize", async () => {
  const uri = new URL(databaseUri);
  uri.pathname = "/mediconnect_smoke_model_init";
  uri.search = "?directConnection=true";
  const client = new MongoClient(uri.href);
  let fixture;
  try {
    const db = client.db();
    const appointments = db.collection("appointments");
    await appointments.createIndex({ bookingSlotKey: 1 }, slotKeyIndex);
    await appointments.createIndex({ status: 1, createdAt: -1 }, { sparse: true });
    const { insertedId } = await db.collection("doctors").insertOne({
      name: "Synthetic Index Doctor", slug: "synthetic-index-doctor", specialization: "General physician",
      availability: "Available", fees: "INR 500",
    });
    const port = await freePort();
    const base = `http://${host}:${port}`;
    fixture = start(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(port)], {
      ...serverEnvironment, MONGODB_URI: uri.href,
    }, true);
    await waitFor(fixture, "local model initialization fixture", async () => {
      const response = await request("/api/health/live", { base });
      await response.body?.cancel();
      return response.ok;
    });
    const call = (path, options) => request(path, { ...options, base });
    await read(await call("/api/users", { method: "POST", body: patient }), 201);
    const cookie = await login(call, "/api/users", patient, "patientToken", "PUT");
    const body = { doctor: "Synthetic Index Doctor", doctorId: String(insertedId), date: "2099-01-02",
      time: "09:00 AM", symptoms: "Synthetic callback" };
    await read(await call("/api/appointments?scope=patient", { method: "POST", cookie, body }), 201);
    await read(await call("/api/appointments?scope=patient", { method: "POST", cookie, body }), 409);
    assert.equal(await appointments.countDocuments({ doctorId: body.doctorId }), 1);
    await waitFor(fixture, "sanitized index initialization event", () =>
      fixture.output.includes('"event":"booking_model_init_failed"'));
  } finally {
    try { await stop(fixture); } finally { await client.close(); }
  }
});

test("MongoDB revokes individual patient and doctor sessions across app instances and transports", { timeout: 45000 }, async () => {
  const p = { ...patient, email: "session-patient@example.test" };
  const d = { ...doctor, email: "session-doctor@example.test", name: "Session Doctor" };
  await read(await request("/api/auth/signup", { method: "POST", body: p }), 201);
  const client = new MongoClient(databaseUri, { directConnection: true });
  const tokenValue = (cookie) => cookie.slice(cookie.indexOf("=") + 1);
  const bearer = (cookie) => ({ authorization: `Bearer ${tokenValue(cookie)}`, base: secondUrl });
  try {
    const db = client.db();
    await db.collection("doctors").insertOne({
      name: d.name, email: d.email, password: await bcrypt.hash(d.password, 10), slug: "session-doctor",
      specialization: "General physician", availability: "Available",
    });
    const sessions = db.collection("account_sessions");
    assert.ok((await sessions.indexes()).some((index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));

    for (const { role, path, loginPath, logoutPath, account, pagePath } of [
      { role: "patient", path: "/api/profile", loginPath: "/api/auth/login", logoutPath: "/api/users", account: p, pagePath: "/my-appointments" },
      { role: "doctor", path: "/api/doctors/me", loginPath: "/api/doctors/login", logoutPath: "/api/doctors/login", account: d, pagePath: "/doctor/profile" },
    ]) {
      const cookieName = `${role}Token`;
      const appointments = `/api/appointments?scope=${role}`;
      const sessionPath = `/api/auth/session?role=${role}`;
      const [first, second, expiring] = await Promise.all([
        signIn(loginPath, account, cookieName), signIn(loginPath, account, cookieName), signIn(loginPath, account, cookieName),
      ]);
      assert.equal(new Set([first, second, expiring]).size, 3);
      const [firstClaims, secondClaims, expiringClaims] = [first, second, expiring].map((value) => jwt.decode(tokenValue(value)));
      assert.equal(firstClaims.id, secondClaims.id);
      const document = await sessions.findOne({ _id: firstClaims.jti });
      assert.deepEqual(document, {
        _id: firstClaims.jti, role, accountId: firstClaims.id, expiresAt: new Date(firstClaims.exp * 1000),
      });
      const legacy = jwt.sign({ role, email: account.email, id: firstClaims.id }, testSecret, { expiresIn: 300 });
      await read(await request(path, { cookie: `${cookieName}=${legacy}` }), 401);
      await read(await request(path, { authorization: `Bearer ${legacy}` }), 401);
      const valid = await request(path, bearer(first));
      assert.match(valid.headers.get("cache-control"), /private, no-store/i);
      await read(valid, 200);
      await read(await request(logoutPath, { method: "DELETE", ...bearer(second), cookie: first }), 400);
      await read(await request(logoutPath, { method: "DELETE", cookie: first }), 200);
      assert.equal(await sessions.findOne({ _id: firstClaims.jti }), null);
      for (const credentials of [{ cookie: first, base: secondUrl }, bearer(first)]) {
        await read(await request(path, credentials), 401);
        await read(await request(appointments, credentials), 401);
        await read(await request(appointments, { ...credentials, method: "PATCH", body: {} }), 401);
        await read(await request(`/api/profile/image?role=${role}`, { ...credentials, method: "POST" }), 401);
      }
      if (role === "patient") {
        await read(await request(appointments, { ...bearer(first), method: "POST", body: {} }), 401);
      }
      assert.deepEqual(await read(await request(sessionPath, { cookie: first, base: secondUrl }), 200), { role: null });
      const redirected = await request(pagePath, { cookie: first, base: secondUrl });
      assert.equal(redirected.status, 307);
      assert.match(redirected.headers.get("cache-control"), /private, no-store/i);
      await redirected.body?.cancel();

      await read(await request(path, bearer(second)), 200);
      await read(await request(logoutPath, { ...bearer(second), method: "DELETE" }), 200);
      await read(await request(path, { cookie: second }), 401);
      assert.equal(await sessions.findOne({ _id: secondClaims.jti }), null);
      await read(await request(path, bearer(expiring)), 200);
      const expiredJwt = jwt.sign({ ...expiringClaims, exp: Math.floor(Date.now() / 1000) - 1 }, testSecret);
      await read(await request(path, { authorization: `Bearer ${expiredJwt}` }), 401);
      await sessions.updateOne({ _id: expiringClaims.jti }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      await read(await request(path, bearer(expiring)), 401);
    }
  } finally { await client.close(); }
});
