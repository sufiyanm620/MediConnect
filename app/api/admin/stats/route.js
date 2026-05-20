import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { doctors as defaultDoctors } from "@/lib/doctors";
import { jsonError, serializeMongoDocuments } from "@/lib/api";

export async function GET(req) {
  if (!verifyAdminRequest(req)) {
    return jsonError("Admin access required", 401);
  }

  const db = await connectDB();
  const doctorsCollection = db.collection("doctors");
  const doctorCount = await doctorsCollection.estimatedDocumentCount();

  if (doctorCount === 0) {
    await doctorsCollection.createIndex({ slug: 1 }, { unique: true });
    await doctorsCollection.insertMany(
      defaultDoctors.map((doctor) => ({
        ...doctor,
        createdAt: new Date(),
        source: "seed",
      }))
    );
  }

  const [doctors, appointments, patients, latestBookings] = await Promise.all([
    doctorsCollection.estimatedDocumentCount(),
    db.collection("appointments").estimatedDocumentCount(),
    db.collection("users").estimatedDocumentCount(),
    db.collection("appointments").find({}).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);

  return NextResponse.json({
    doctors,
    appointments,
    patients,
    latestBookings: serializeMongoDocuments(latestBookings),
  });
}
