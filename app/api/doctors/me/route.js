import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { generateTimeSlots } from "@/lib/appointment-slots";
import { verifyRoleRequest } from "@/lib/auth";
import Doctor from "@/models/Doctor";
import { cleanObject, jsonError, readJson } from "@/lib/api";
import { doctorResponse, doctorStateFields, ownDoctorFields } from "@/lib/response-fields";
import { doctorSessionFilter } from "@/lib/doctor-access";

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
    const doctor = await Doctor.findOne(doctorSessionFilter(doctorPayload))
      .select([...ownDoctorFields, ...doctorStateFields].join(" ")).lean();
    if (!doctor) return jsonError("Authentication required", 401);

    return NextResponse.json(doctorResponse(doctor, "own"));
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
    if ([...doctorStateFields, "sessionVersion", "bookingFence"].some((key) => Object.hasOwn(body, key))) {
      return jsonError("Doctor account status cannot be changed from the profile", 403);
    }
    if (!generateTimeSlots(body.availabilityTimings).length) return jsonError("Invalid availability timings");

    await connectDB();

    const doctor = await Doctor.findOneAndUpdate(
      doctorSessionFilter(doctorPayload),
      { $set: cleanObject(body, editableFields) },
      { new: true, runValidators: true }
    );

    if (!doctor) {
      return jsonError("Authentication required", 401);
    }

    return NextResponse.json({
      message: "Doctor profile updated",
      doctor: doctorResponse(doctor, "own"),
    });
  } catch {
    return jsonError("Unable to update doctor profile", 500);
  }
}
