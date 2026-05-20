import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { verifyRoleRequest } from "@/lib/auth";
import {
  appointmentStatuses,
  jsonError,
  normalizeEmail,
  normalizeText,
  readJson,
  serializeMongoDocuments,
} from "@/lib/api";

function getAppointmentCollection(db) {
  return db.collection("appointments");
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const email = normalizeEmail(searchParams.get("email"));
  const doctorPayload = verifyRoleRequest(req, "doctor", "doctorToken");

  if (!email && !doctorPayload && !verifyAdminRequest(req)) {
    return jsonError("Admin access required", 401);
  }

  const db = await connectDB();
  const query = email
    ? { email }
    : doctorPayload
    ? {
        $or: [
          { doctorId: doctorPayload.id },
          { doctorEmail: doctorPayload.email },
          { doctor: doctorPayload.name },
        ],
      }
    : {};
  const appointments = await db
    .collection("appointments")
    .find(query)
    .sort({ createdAt: -1 })
    .toArray();

  return NextResponse.json(serializeMongoDocuments(appointments));
}

export async function POST(req) {
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const doctor = normalizeText(body.doctor);
  const name = normalizeText(body.name);
  const email = normalizeEmail(body.email);
  const date = normalizeText(body.date);
  const time = normalizeText(body.time);
  const symptoms = normalizeText(body.symptoms);
  const status = normalizeText(body.status) || "pending";

  if (!doctor || !name || !email || !date || !time || !symptoms) {
    return jsonError("All appointment fields are required");
  }

  if (!appointmentStatuses.has(status) || status !== "pending") {
    return jsonError("New appointments must start as pending");
  }

  const db = await connectDB();
  const appointments = getAppointmentCollection(db);
  const doctorRecord = await db.collection("doctors").findOne({ name: doctor });

  await appointments.createIndex({ email: 1, createdAt: -1 });
  await appointments.createIndex({ doctorId: 1, createdAt: -1 });
  await appointments.createIndex({ doctorEmail: 1, createdAt: -1 });
  await appointments.createIndex({ status: 1, createdAt: -1 });

  const result = await appointments.insertOne({
    doctor,
    doctorId: doctorRecord?._id?.toString() || "",
    doctorEmail: doctorRecord?.email || "",
    name,
    email,
    date,
    time,
    symptoms,
    status,
    createdAt: new Date(),
  });

  return NextResponse.json({
    message: "Appointment booked successfully",
    id: result.insertedId.toString(),
  });
}

export async function PATCH(req) {
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const id = normalizeText(body.id);
  const status = normalizeText(body.status);

  if (!id || !status) {
    return jsonError("Appointment id and status are required");
  }

  if (!ObjectId.isValid(id)) {
    return jsonError("Invalid appointment id");
  }

  if (!appointmentStatuses.has(status)) {
    return jsonError("Invalid appointment status");
  }

  const doctorPayload = verifyRoleRequest(req, "doctor", "doctorToken");
  const canDoctorUpdate = doctorPayload && ["approved", "rejected", "completed"].includes(status);

  if (status !== "cancelled" && !canDoctorUpdate && !verifyAdminRequest(req)) {
    return jsonError("Admin access required", 401);
  }

  const db = await connectDB();
  const filter = doctorPayload
    ? {
        _id: new ObjectId(id),
        $or: [
          { doctorId: doctorPayload.id },
          { doctorEmail: doctorPayload.email },
          { doctor: doctorPayload.name },
        ],
      }
    : { _id: new ObjectId(id) };
  const result = await getAppointmentCollection(db).updateOne(
    filter,
    { $set: { status, updatedAt: new Date() } }
  );

  if (result.matchedCount === 0) {
    return jsonError("Appointment not found", 404);
  }

  return NextResponse.json({ message: "Updated" });
}

export async function DELETE(req) {
  if (!verifyAdminRequest(req)) {
    return jsonError("Admin access required", 401);
  }

  const db = await connectDB();
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const id = normalizeText(body.id);

  if (!id) {
    return jsonError("Appointment id is required");
  }

  if (!ObjectId.isValid(id)) {
    return jsonError("Invalid appointment id");
  }

  const result = await getAppointmentCollection(db).deleteOne({
    _id: new ObjectId(id),
  });

  if (result.deletedCount === 0) {
    return jsonError("Appointment not found", 404);
  }

  return NextResponse.json({ message: "Deleted" });
}
