import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { doctors as defaultDoctors } from "@/lib/doctors";
import Doctor from "@/models/Doctor";
import Appointment from "@/models/Appointment";
import User from "@/models/User";
import { jsonError, serializeMongoDocuments } from "@/lib/api";

async function seedDoctorsIfEmpty() {
  const doctorCount = await Doctor.estimatedDocumentCount();

  if (doctorCount > 0) {
    return;
  }

  await Doctor.insertMany(
    defaultDoctors.map((doctor) => ({
      ...doctor,
      source: "seed",
    }))
  );
}

export async function GET(req) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    await connectDB();
    await seedDoctorsIfEmpty();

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
