import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { generateTimeSlots } from "@/lib/appointment-slots";
import { verifyRoleRequest } from "@/lib/auth";
import Doctor from "@/models/Doctor";
import { cleanObject, jsonError, readJson } from "@/lib/api";
import { ownDoctorFields, pickFields } from "@/lib/response-fields";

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

export async function GET(req) {
  try {
    const doctorPayload = verifyRoleRequest(req, "doctor");

    if (!doctorPayload) return jsonError("Authentication required", 401);

    await connectDB();
    const doctor = await Doctor.findById(doctorPayload.id).select(ownDoctorFields.join(" ")).lean();
    if (!doctor) return jsonError("Doctor not found", 404);

    return NextResponse.json(pickFields(doctor, ownDoctorFields));
  } catch {
    return jsonError("Unable to fetch doctor profile", 500);
  }
}

export async function PATCH(req) {
  try {
    const doctorPayload = verifyRoleRequest(req, "doctor");

    if (!doctorPayload) {
      return jsonError("Authentication required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }
    if (!generateTimeSlots(body.availabilityTimings).length) return jsonError("Invalid availability timings");

    await connectDB();

    const doctor = await Doctor.findByIdAndUpdate(
      doctorPayload.id,
      cleanObject(body, editableFields),
      { new: true, runValidators: true }
    );

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    return NextResponse.json({
      message: "Doctor profile updated",
      doctor: pickFields(doctor, ownDoctorFields),
    });
  } catch {
    return jsonError("Unable to update doctor profile", 500);
  }
}
