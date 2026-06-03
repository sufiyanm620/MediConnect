import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const apply = process.argv.includes("--apply");
const activeStatuses = ["pending", "approved"];

if (!uri) {
  throw new Error("MONGODB_URI is required.");
}

function buildBookingSlotKey(appointment) {
  const date = appointment.appointmentDate || appointment.date;
  const time = appointment.appointmentTime || appointment.time;

  if (!appointment.doctorId || !date || !time) {
    return "";
  }

  return `${appointment.doctorId}:${date}:${time}`;
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db();
  const appointments = db.collection("appointments");

  const duplicateSlots = await appointments
    .aggregate([
      {
        $match: {
          status: { $in: activeStatuses },
          doctorId: { $exists: true, $ne: "" },
          $and: [
            { $or: [{ appointmentDate: { $exists: true } }, { date: { $exists: true } }] },
            { $or: [{ appointmentTime: { $exists: true } }, { time: { $exists: true } }] },
          ],
        },
      },
      {
        $project: {
          doctorId: 1,
          date: { $ifNull: ["$appointmentDate", "$date"] },
          time: { $ifNull: ["$appointmentTime", "$time"] },
        },
      },
      {
        $group: {
          _id: { doctorId: "$doctorId", date: "$date", time: "$time" },
          count: { $sum: 1 },
          appointmentIds: { $push: "$_id" },
        },
      },
      { $match: { count: { $gt: 1 } } },
    ])
    .toArray();

  if (duplicateSlots.length > 0) {
    console.error("Duplicate active appointment slots found. Resolve these before applying the migration.");
    console.error(JSON.stringify(duplicateSlots, null, 2));
    process.exitCode = 1;
  } else if (!apply) {
    const activeWithoutKey = await appointments.countDocuments({
      status: { $in: activeStatuses },
      bookingSlotKey: { $exists: false },
    });

    console.log(`Dry run complete. Active appointments needing bookingSlotKey: ${activeWithoutKey}`);
    console.log("Run with --apply to backfill keys and create the unique index.");
  } else {
    const activeAppointments = await appointments
      .find({
        status: { $in: activeStatuses },
        bookingSlotKey: { $exists: false },
      })
      .toArray();

    let backfilled = 0;

    for (const appointment of activeAppointments) {
      const bookingSlotKey = buildBookingSlotKey(appointment);

      if (!bookingSlotKey) {
        continue;
      }

      const result = await appointments.updateOne(
        { _id: appointment._id, bookingSlotKey: { $exists: false } },
        { $set: { bookingSlotKey } }
      );

      backfilled += result.modifiedCount;
    }

    const inactiveResult = await appointments.updateMany(
      { status: { $nin: activeStatuses }, bookingSlotKey: { $exists: true } },
      { $unset: { bookingSlotKey: "" } }
    );

    await appointments.createIndex(
      { bookingSlotKey: 1 },
      {
        name: "bookingSlotKey_1",
        unique: true,
        partialFilterExpression: { bookingSlotKey: { $exists: true } },
      }
    );

    console.log(`Backfilled bookingSlotKey on ${backfilled} active appointments.`);
    console.log(`Cleared bookingSlotKey on ${inactiveResult.modifiedCount} inactive appointments.`);
    console.log("Unique bookingSlotKey index is ready.");
  }
} finally {
  await client.close();
}
