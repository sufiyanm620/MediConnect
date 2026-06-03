import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import Doctor from "@/models/Doctor";
import Appointment from "@/models/Appointment";
import { verifyAdminRequest } from "@/lib/admin-auth";
import {
  cleanObject,
  jsonError,
  normalizeText,
  readJson,
  serializeMongoDocument,
} from "@/lib/api";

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
  "patients",
  "address",
];

function withoutPassword(document) {
  if (!document) return null;

  const safeDocument = document.toObject ? document.toObject() : { ...document };
  delete safeDocument.password;
  return safeDocument;
}

export async function GET(_req, { params }) {
  try {
    const { id } = await params;

    await connectDB();

    const doctor = mongoose.Types.ObjectId.isValid(id)
      ? await Doctor.findById(id)
      : await Doctor.findOne({ slug: id });

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    return NextResponse.json(serializeMongoDocument(withoutPassword(doctor)));
  } catch {
    return jsonError("Unable to fetch doctor", 500);
  }
}

export async function PATCH(req, { params }) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    const { id } = await params;
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Valid doctor id is required");
    }

    const updates = cleanObject(body, editableFields);

    if (updates.name !== undefined && !normalizeText(updates.name)) {
      return jsonError("Name is required");
    }

    await connectDB();
    const doctor = await Doctor.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    return NextResponse.json({
      message: "Doctor updated",
      doctor: serializeMongoDocument(withoutPassword(doctor)),
    });
  } catch {
    return jsonError("Unable to update doctor", 500);
  }
}

export async function DELETE(req, { params }) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Valid doctor id is required");
    }

    await connectDB();
    const doctor = await Doctor.findById(id).select("_id email name").lean();

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    const appointmentDoctorFilters = [{ doctorId: doctor._id.toString() }];

    if (doctor.email) {
      appointmentDoctorFilters.push({ doctorEmail: doctor.email });
    }

    if (doctor.name) {
      appointmentDoctorFilters.push({ doctor: doctor.name });
    }

    const appointmentCount = await Appointment.countDocuments({
      $or: appointmentDoctorFilters,
    });

    if (appointmentCount > 0) {
      return jsonError(
        "Doctor cannot be deleted because existing appointments are linked to this doctor.",
        409
      );
    }

    await Doctor.deleteOne({ _id: id });

    return NextResponse.json({ message: "Doctor deleted" });
  } catch {
    return jsonError("Unable to delete doctor", 500);
  }
}
