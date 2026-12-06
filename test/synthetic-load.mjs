import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import bcrypt from "bcryptjs";
import { MongoClient, ObjectId } from "mongodb";
import { doctor, localStack, patient, read, requestTo, signIn } from "./local-stack.mjs";
import { summarizeLatency } from "./load-metrics.mjs";

const plan = {
  poolsPerServer: [2, 15], concurrency: [1, 8, 24], readsPerRun: 180,
  doctors: 1000, appointments: 6000, contendingBookings: 24, instances: 2,
};

function scheduled() {
  return new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
}

async function prepare(db, request) {
  await read(await request("/api/users", { method: "POST", body: patient }), 201);
  const cookie = await signIn(request, "/api/users", patient, "patientToken", "PUT");
  const account = await read(await request("/api/profile", { cookie }), 200);
  const createdAt = new Date("2024-01-01T00:00:00Z");
  const target = { ...doctor, password: await bcrypt.hash(doctor.password, 10), _id: new ObjectId(),
    fees: "INR 350", slug: "load-target", specialization: "Cardiology", availability: "Available", createdAt };
  const others = Array.from({ length: plan.doctors - 1 }, (_, index) => ({
    _id: new ObjectId(), slug: `clinician-${index}`, name: `Synthetic Clinician ${index}`,
    specialization: index % 4 === 0 ? "Cardiology" : "Dermatologist",
    createdAt, availability: "Available", fees: "INR 400", location: "Synthetic City",
  }));
  await db.collection("doctors").insertMany([target, ...others]);
  await db.collection("appointments").insertMany(Array.from({ length: plan.appointments }, (_, index) => ({
    doctorId: String(index % 3 === 0 ? target._id : others[index % others.length]._id),
    patientId: index % 2 ? account._id : String(new ObjectId()),
    name: "Synthetic Patient", email: `synthetic-${index % 80}@example.test`, doctor: target.name,
    createdAt, date: "2024-01-05", time: "10:00 AM", status: "completed", fees: "INR 350",
    paymentStatus: index % 4 === 0 ? "paid" : "unpaid",
  })));
  const doctorCookie = await signIn(request, "/api/doctors/login", doctor, "doctorToken");
  return { cookie, doctorCookie, target, others };
}

async function sample(operations, count, concurrency) {
  let next = 0;
  const groups = new Map();
  const begins = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < count) {
      const index = next++;
      const [name, action, allowed] = operations[index % operations.length];
      const start = performance.now();
      let status;
      try {
        const response = await action(index);
        await response.arrayBuffer();
        status = response.status;
      } catch { status = "network"; }
      const rows = groups.get(name) || [];
      rows.push({ status, ms: performance.now() - start, expected: allowed.includes(status) });
      groups.set(name, rows);
    }
  }));
  const elapsed = performance.now() - begins;
  return {
    total: summarizeLatency([...groups.values()].flat(), elapsed),
    byEndpoint: Object.fromEntries([...groups].map(([key, rows]) => [key, summarizeLatency(rows, elapsed)])),
  };
}

function operationCounts(apps) {
  return apps.map(({ process }) => {
    const counts = {};
    for (const line of process.output.split("\n")) {
      if (!line.startsWith("{")) continue;
      try {
        const { event } = JSON.parse(line);
        if (["booking_conflict", "booking_index_unavailable", "booking_model_init_failed", "booking_topology_unavailable", "transaction_failed"].includes(event)) {
          counts[event] = (counts[event] || 0) + 1;
        }
      } catch { /* Only structured, known events are included in the report. */ }
    }
    return counts;
  });
}

async function exercise(poolSize) {
  const stack = await localStack({ poolSize });
  const client = new MongoClient(stack.uri, { directConnection: true });
  const request = (path, options, index = 0) => requestTo(stack.apps[index % stack.apps.length].url, path, options);
  try {
    const db = client.db();
    const { cookie, doctorCookie, target, others } = await prepare(db, request);
    const directory = "/api/doctors?limit=25&specialty=Cardiology";
    const first = await request(directory);
    const cursor = first.headers.get("x-next-cursor");
    assert.ok(cursor);
    await first.arrayBuffer();
    const reads = [
      ["directory", (i) => request(directory, {}, i), [200]],
      ["search", (i) => request(directory + "&q=Synthetic+City", {}, i), [200]],
      ["cursor", (i) => request(directory + "&after=" + cursor, {}, i), [200]],
      ["doctorDashboard", (i) => request("/api/appointments?scope=doctor&view=dashboard", { cookie: doctorCookie }, i), [200]],
      ["patientDashboard", (i) => request("/api/appointments?scope=patient&view=dashboard", { cookie }, i), [200]],
      ["adminDenied", (i) => request("/api/admin/doctors?limit=10", { cookie: doctorCookie }, i), [401]],
    ];
    const initial = await db.admin().serverStatus();
    for (const concurrency of plan.concurrency) {
      const metrics = await sample(reads, plan.readsPerRun, concurrency);
      const status = await db.admin().serverStatus();
      console.log(JSON.stringify({ poolSize, concurrency, scenario: "mixedReads", ...metrics,
        mongoConnections: { observed: status.connections.current, openedSinceSetup: status.connections.totalCreated - initial.connections.totalCreated } }));
      assert.equal(metrics.total.errors, 0);
    }
    const date = scheduled();
    const book = (entry, index) => request("/api/appointments?scope=patient", {
      method: "POST", cookie, body: { doctor: entry.name, doctorId: String(entry._id), date, time: "09:00 AM",
        fees: "INR 1", symptoms: "Synthetic appointment" },
    }, index);
    const race = await sample([["sameSlot", (i) => book(target, i), [201, 409]]], plan.contendingBookings, plan.contendingBookings);
    console.log(JSON.stringify({ poolSize, scenario: "contendedBooking", ...race, eventsByInstance: operationCounts(stack.apps) }));
    assert.equal(race.total.errors, 0);
    assert.equal(race.total.statuses[201], 1);
    assert.equal(race.total.statuses[409], plan.contendingBookings - 1);
    const rows = await db.collection("appointments").find({ doctorId: String(target._id), date, status: "pending" }).toArray();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].fees, target.fees);

    const parallel = await sample([["separateSlots", (i) => book(others[i], i), [201]]], 24, 8);
    console.log(JSON.stringify({ poolSize, scenario: "uncontendedBooking", ...parallel }));
    assert.equal(parallel.total.errors, 0);
    const throttled = await sample([["loginThrottle", (i) => request(i % 2 ? "/api/auth/login" : "/api/users", {
      method: i % 2 ? "POST" : "PUT", body: { email: "throttle-load@example.test", password: "synthetic-invalid" },
    }, i), [401, 429]]], 12, 12);
    console.log(JSON.stringify({ poolSize, scenario: "sharedRateLimit", ...throttled }));
    assert.equal(throttled.total.errors, 0);
    assert.equal(throttled.total.statuses[401], 10);
    assert.equal(throttled.total.statuses[429], 2);
  } finally {
    try { await client.close(); } finally { await stack.close(); }
  }
}

if (process.argv.length === 3 && process.argv[2] === "--plan") {
  console.log(JSON.stringify(plan, null, 2));
} else if (process.argv.length === 2) {
  for (const pool of plan.poolsPerServer) await exercise(pool);
} else {
  throw new Error("This benchmark accepts only --plan and never accepts an external target");
}
