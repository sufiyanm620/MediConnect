import { NextResponse } from "next/server";
import { doctorResponse, doctorStateFields, publicDoctorFields } from "@/lib/response-fields";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { generateTimeSlots } from "@/lib/appointment-slots";
import Doctor from "@/models/Doctor";
import { getAdminRequestSession } from "@/lib/admin-auth";
import { availabilityOptions, changeDoctorState, DoctorOperationError, lifecycleActions } from "@/lib/doctor-lifecycle";
import { publicDoctorFilter } from "@/lib/doctor-state";
import { listDoctors } from "@/services/doctor-directory";
import { publicReviewSummary } from "@/services/appointment-reads";
import {
  cleanObject,
  jsonError,
  normalizeText,
  readJson,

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


export async function GET(req, { params }) {
  try {
    const { id } = await params;

    await connectDB();

    const lookup = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
    const doctor = await Doctor.findOne({ ...lookup, ...publicDoctorFilter })
      .select([...publicDoctorFields, ...doctorStateFields].join(" ")).lean();

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    if (new URL(req.url).searchParams.get("details") === "1") {
      const [{ items }, summary] = await Promise.all([
        listDoctors(new URLSearchParams({ specialty: doctor.specialization, omit: doctor.slug || "", limit: "6" })),
        publicReviewSummary(doctor),
      ]);
      return NextResponse.json({ ...doctorResponse(doctor), ...summary, related: items.filter(({ _id }) => _id !== String(doctor._id)).slice(0, 5) });
    }
    return NextResponse.json(doctorResponse(doctor));
  } catch {
    return jsonError("Unable to fetch doctor", 500);
  }
}

export async function PATCH(req, { params }) {
  try {
    const actor = await getAdminRequestSession(req);
    if (!actor) {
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

    if (Object.hasOwn(body, "action")) {
      const { action } = body;
      const reason = normalizeText(body.reason);
      if (!lifecycleActions.has(action)) return jsonError("Invalid doctor account action");
      if (!reason || reason.length > 500) return jsonError("A reason of 1 to 500 characters is required");
      const doctor = await changeDoctorState({ id, action, actor, reason });
      return NextResponse.json({ message: "Doctor account updated", doctor: doctorResponse(doctor, "admin") });
    }

    const updates = cleanObject(body, editableFields);
    if (updates.availabilityTimings !== undefined && !generateTimeSlots(updates.availabilityTimings).length) {
      return jsonError("Invalid availability timings");
    }

    if (updates.name !== undefined && !normalizeText(updates.name)) {
      return jsonError("Name is required");
    }

    if (updates.availability !== undefined && !availabilityOptions.has(updates.availability)) {
      return jsonError("Invalid availability");
    }

    await connectDB();
    const doctor = updates.availability === undefined
      ? await Doctor.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true })
      : await changeDoctorState({ id, action: "availability", actor, updates,
        reason: "Admin updated appointment availability" });

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    return NextResponse.json({
      message: "Doctor updated",
      doctor: doctorResponse(doctor, "own"),
    });
  } catch (error) {
    if (error instanceof DoctorOperationError) return jsonError(error.message, error.status);
    return jsonError("Unable to update doctor", 500);
  }
}

export async function DELETE(req, { params }) {
  try {
    const actor = await getAdminRequestSession(req);
    if (!actor) {
      return jsonError("Admin access required", 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Valid doctor id is required");
    }

    // Keep the existing route compatible, but archive instead of deleting.
    const doctor = await changeDoctorState({ id, action: "archive", actor, reason: "Archived through doctor removal route" });
    return NextResponse.json({ message: "Doctor archived", doctor: doctorResponse(doctor, "admin") });
  } catch (error) {
    if (error instanceof DoctorOperationError) return jsonError(error.message, error.status);
    return jsonError("Unable to archive doctor", 500);
  }
}
