import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { verifyRoleRequest } from "@/lib/auth";
import Doctor from "@/models/Doctor";
import { cleanObject, jsonError, readJson, serializeMongoDocument } from "@/lib/api";

const editableFields = [
  "name",
  "specialization",
  "degree",
  "experience",
  "location",
  "fees",
  "about",
  "focus",
  "image",
  "availability",
  "availabilityTimings",
  "address",
];

function withoutPassword(document) {
  if (!document) return null;

  const safeDocument = document.toObject ? document.toObject() : { ...document };
  delete safeDocument.password;
  return safeDocument;
}

export async function GET(req) {
  const doctorPayload = verifyRoleRequest(req, "doctor", "doctorToken");

  if (!doctorPayload) {
    return jsonError("Doctor access required", 401);
  }

  await connectDB();
  const doctor = mongoose.Types.ObjectId.isValid(doctorPayload.id)
    ? await Doctor.findById(doctorPayload.id)
    : await Doctor.findOne({ email: doctorPayload.email });

  if (!doctor) {
    return jsonError("Doctor not found", 404);
  }

  return NextResponse.json(serializeMongoDocument(withoutPassword(doctor)));
}

export async function PATCH(req) {
  try {
    const doctorPayload = verifyRoleRequest(req, "doctor", "doctorToken");

    if (!doctorPayload) {
      return jsonError("Doctor access required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    await connectDB();

    const filter = mongoose.Types.ObjectId.isValid(doctorPayload.id)
      ? { _id: doctorPayload.id }
      : { email: doctorPayload.email };
    const doctor = await Doctor.findOneAndUpdate(
      filter,
      cleanObject(body, editableFields),
      { new: true, runValidators: true }
    );

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    return NextResponse.json({
      message: "Doctor profile updated",
      doctor: serializeMongoDocument(withoutPassword(doctor)),
    });
  } catch {
    return jsonError("Unable to update doctor profile", 500);
  }
}
