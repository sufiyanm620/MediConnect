import { connectDB } from "@/lib/mongodb";
import { hasSlotKeyIndex } from "@/lib/booking-slot";
import { operationEvent } from "@/lib/operations";
import { accountSessionCollection } from "@/lib/auth-store";

export function supportsTransactions(hello) {
  return hello.isWritablePrimary === true && Number(hello.logicalSessionTimeoutMinutes) > 0 &&
    (typeof hello.setName === "string" || hello.msg === "isdbgrid");
}

async function indexesFor(db, collection) {
  try {
    return await db.collection(collection).listIndexes({ maxTimeMS: 1500 }).toArray();
  } catch (error) {
    if (error.code === 26) return [];
    throw error;
  }
}

function hasAuthTTL(indexes) {
  return indexes.some((index) => Object.keys(index.key).length === 1 && index.key.expiresAt === 1 &&
    Number(index.expireAfterSeconds) === 0 && !index.partialFilterExpression);
}

export async function bookingWriteReady(db) {
  try {
    const hello = await db.command({ hello: 1 }, { readPreference: "primary", maxTimeMS: 1500 });
    if (!supportsTransactions(hello)) {
      operationEvent("booking_topology_unavailable");
      return false;
    }
    if (hasSlotKeyIndex(await indexesFor(db, "appointments"))) return true;
  } catch { /* Report sanitized details only. */ }
  operationEvent("booking_index_unavailable");
  return false;
}

async function probeReadiness() {
  const checks = { database: "unavailable", transactions: "unknown", bookingIndex: "unknown", authIndexes: "unknown" };
  try {
    const mongoose = await connectDB();
    const db = mongoose.connection.db;
    const hello = await db.command({ hello: 1 }, { readPreference: "primary", maxTimeMS: 1500 });
    checks.database = "ok";
    checks.transactions = supportsTransactions(hello) ? "unknown" : "unsupported";
    const [appointments, admin, accounts, throttle] = await Promise.all([
      indexesFor(db, "appointments"), indexesFor(db, "admin_sessions"), indexesFor(db, accountSessionCollection),
      indexesFor(db, "auth_rate_limits"),
    ]);
    checks.bookingIndex = hasSlotKeyIndex(appointments) ? "ok" : "missing";
    checks.authIndexes = [admin, accounts, throttle].every(hasAuthTTL) ? "ok" : "missing";
    if (checks.transactions !== "unsupported") {
      try {
        await mongoose.connection.getClient().withSession(async (session) => {
          session.startTransaction({ readConcern: { level: "snapshot" }, readPreference: "primary" });
          try {
            await db.collection("appointments").findOne({}, { session, projection: { _id: 1 }, maxTimeMS: 1500 });
          } finally {
            await session.abortTransaction();
          }
        });
        checks.transactions = "ok";
      } catch {
        checks.transactions = "unavailable";
      }
    }
  } catch { /* Details stay internal. */ }
  const ready = Object.values(checks).every((value) => value === "ok");
  if (!ready) operationEvent("readiness_failed");
  return { status: ready ? "ready" : "not_ready", checks };
}

let inFlight;
let cache;
export function databaseReadiness() {
  if (cache && cache.expires > Date.now()) return Promise.resolve(cache.value);
  inFlight ??= probeReadiness().then((value) => {
    cache = { value, expires: Date.now() + 1000 };
    return value;
  }).finally(() => { inFlight = undefined; });
  return inFlight;
}
