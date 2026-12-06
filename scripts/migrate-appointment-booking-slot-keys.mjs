import { MongoClient } from "mongodb";
import { activeBookingStatuses, canonicalBookingSlot, hasSlotKeyIndex, slotKeyIndex } from "../lib/booking-slot.js";
import { ownershipIssues } from "../lib/appointment-ownership.js";

const maxScan = 100_000;
const snapshotFields = ["status", "doctorId", "date", "time", "appointmentDate", "appointmentTime", "patientId", "userId"];
const terminal = new Set(["rejected", "cancelled", "completed"]);

function readOptions() {
  const target = new URL(process.env.BOOKING_AUDIT_URI);
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" ||
      !target.port || target.username || target.password || target.search || target.hash ||
      !/^\/mediconnect_(?:audit|smoke)(?:_[a-z0-9]+)*$/.test(target.pathname)) {
    throw new Error("Use an isolated loopback audit database");
  }
  const args = process.argv.slice(2);
  const limit = Number(args.find((arg) => arg.startsWith("--limit="))?.slice(8) ?? 100);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000 ||
      args.some((arg) => !["--apply", "--include-ids"].includes(arg) && !/^--limit=\d+$/.test(arg))) {
    throw new Error("Invalid migration options");
  }
  return { target, limit, apply: args.includes("--apply"), includeIds: args.includes("--include-ids") };
}

async function indexesFor(collection) {
  try {
    return await collection.listIndexes().toArray();
  } catch (error) {
    if (error?.code === 26) return [];
    throw error;
  }
}

async function inspect(collection, { limit, includeIds }) {
  const report = {
    records: 0, active: 0, needsBackfill: 0, duplicateSlots: 0, malformed: 0,
    ambiguousOwnership: 0, inconsistentKeys: 0, blockers: 0,
  };
  const candidates = [];
  const groups = new Map();
  const cursor = collection.find({}, { projection: Object.fromEntries(
    [...snapshotFields, "bookingSlotKey"].map((field) => [field, 1])
  ) }).sort({ _id: 1 });
  function flag(row, issue) {
    if (includeIds) console.log(JSON.stringify({ appointmentId: String(row._id), issue }));
  }
  for await (const row of cursor) {
    if (++report.records > maxScan) throw new Error("Audit scan exceeded its safety limit");
    const active = activeBookingStatuses.includes(row.status);
    const owns = ownershipIssues(row);
    const slot = canonicalBookingSlot(row);
    let blocker = false;
    if (owns.length) {
      report.ambiguousOwnership += 1;
      flag(row, owns);
      blocker ||= active;
    }
    if (!slot || (!active && !terminal.has(row.status))) {
      report.malformed += 1;
      flag(row, "malformed appointment");
      blocker ||= active || !terminal.has(row.status);
    }
    if (row.bookingSlotKey !== undefined && (!active || row.bookingSlotKey !== slot?.key)) {
      report.inconsistentKeys += 1;
      flag(row, "inconsistent existing slot key");
      blocker = true;
    }
    if (active) {
      report.active += 1;
      if (slot) {
        const earlier = groups.get(slot.key);
        if (earlier) {
          if (!earlier.duplicate) {
            report.duplicateSlots += 1;
            flag(earlier.row, "duplicate active slot");
          }
          earlier.duplicate = true;
          flag(row, "duplicate active slot");
          blocker = true;
        } else {
          groups.set(slot.key, { row, duplicate: false });
        }
        if (row.bookingSlotKey === undefined) {
          report.needsBackfill += 1;
          if (!blocker && candidates.length < limit) candidates.push({ row, slot });
        }
      }
    }
    if (blocker) report.blockers += 1;
  }
  return { report, candidates };
}

async function main() {
  const options = readOptions();
  const client = new MongoClient(options.target.href, { directConnection: true, serverSelectionTimeoutMS: 5000 });
  try {
    const collection = client.db().collection("appointments");
    const { report, candidates } = await inspect(collection, options);
    let indexes = await indexesFor(collection);
    let indexVerified = hasSlotKeyIndex(indexes);
    const incompatible = indexes.some((index) => index.name === slotKeyIndex.name) && !indexVerified;
    const mode = options.apply ? "apply" : "dry-run";
    let updated = 0;
    if (options.apply) {
      if (report.blockers || incompatible) {
        process.exitCode = 1;
      } else {
        if (!indexVerified) await collection.createIndex({ bookingSlotKey: 1 }, slotKeyIndex);
        indexes = await indexesFor(collection);
        indexVerified = hasSlotKeyIndex(indexes);
        if (!indexVerified) throw new Error("Could not verify the slot index");
        for (const { row, slot } of candidates) {
          const snapshot = Object.fromEntries(snapshotFields.map((field) => [
            field, row[field] === undefined ? { $exists: false } : row[field],
          ]));
          const result = await collection.updateOne(
            { _id: row._id, ...snapshot, bookingSlotKey: { $exists: false } },
            { $set: { bookingSlotKey: slot.key } }
          );
          updated += result.modifiedCount;
        }
      }
    }
    console.log(JSON.stringify({ mode, ...report, updated, indexVerified, incompatibleIndex: incompatible }));
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error("Slot audit failed. Check the isolated database, indexes, and command options.");
  process.exitCode = 1;
});
