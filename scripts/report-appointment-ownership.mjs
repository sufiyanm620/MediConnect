import { MongoClient } from "mongodb";
import { ownershipIssues } from "../lib/appointment-ownership.js";

function localAuditTarget() {
  let target;
  try {
    target = new URL(process.env.OWNERSHIP_AUDIT_URI);
  } catch {
    throw new Error("Configure an isolated loopback audit database");
  }
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" ||
      !target.port || target.username || target.password || target.search || target.hash ||
      !/^\/mediconnect_(?:audit|smoke)(?:_[a-z0-9]+)*$/.test(target.pathname)) {
    throw new Error("Configure an isolated loopback audit database");
  }
  return target;
}

async function main() {
  const target = localAuditTarget();
  const client = new MongoClient(target.href, {
    directConnection: true,
    serverSelectionTimeoutMS: 5000,
  });
  try {
    const rows = client.db().collection("appointments").find({}, {
      projection: { patientId: 1, userId: 1, doctorId: 1 },
    });
    const counts = {};
    let total = 0;
    let flagged = 0;
    for await (const row of rows) {
      total += 1;
      const issues = ownershipIssues(row);
      if (issues.length) {
        flagged += 1;
        for (const issue of issues) counts[issue] = (counts[issue] || 0) + 1;
        if (process.argv.includes("--include-ids")) {
          console.log(JSON.stringify({ appointmentId: String(row._id), issues }));
        }
      }
    }
    console.log(JSON.stringify({ total, flagged, counts }));
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error("Ownership report failed. Check the isolated loopback database configuration.");
  process.exitCode = 1;
});
