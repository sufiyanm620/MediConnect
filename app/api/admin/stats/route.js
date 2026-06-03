import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyAdminRequest } from "@/lib/admin-auth";
import Doctor from "@/models/Doctor";
import Appointment from "@/models/Appointment";
import User from "@/models/User";
import { jsonError, serializeMongoDocuments } from "@/lib/api";

export async function GET(req) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    await connectDB();

    const [doctors, appointments, patients, latestBookings] = await Promise.all([
      Doctor.estimatedDocumentCount(),
      Appointment.estimatedDocumentCount(),
      User.estimatedDocumentCount(),
      Appointment.find({}).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

    return NextResponse.json({
      doctors,
      appointments,
      patients,
      users: patients,
      latestBookings: serializeMongoDocuments(latestBookings),
    });
  } catch {
    return jsonError("Unable to fetch stats", 500);
  }
}
