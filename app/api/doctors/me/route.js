import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getAccountRequestSession, sessionStoreError } from "@/lib/account-sessions";
import Doctor from "@/models/Doctor";
import { jsonError, readJson } from "@/lib/api";
import { doctorResponse, doctorStateFields, ownDoctorFields } from "@/lib/response-fields";
import { doctorSessionFilter } from "@/lib/doctor-access";

import { doctorProfileUpdates } from "@/lib/doctor-profile";
import { InputError } from "@/lib/validation";

export async function GET(req) {
  try {
    const doctorPayload = await getAccountRequestSession(req, "doctor");

    if (!doctorPayload) return jsonError("Authentication required", 401);

    await connectDB();
    const doctor = await Doctor.findOne(doctorSessionFilter(doctorPayload))
      .select([...ownDoctorFields, ...doctorStateFields].join(" ")).lean();
    if (!doctor) return jsonError("Authentication required", 401);

    return NextResponse.json(doctorResponse(doctor, "own"));
  } catch (error) {
    return sessionStoreError(error) || jsonError("Unable to fetch doctor profile", 500);
  }
}

export async function PATCH(req) {
  try {
    const doctorPayload = await getAccountRequestSession(req, "doctor");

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
    const updates = doctorProfileUpdates(body);

    await connectDB();

    const doctor = await Doctor.findOneAndUpdate(
      doctorSessionFilter(doctorPayload),
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!doctor) {
      return jsonError("Authentication required", 401);
    }

    return NextResponse.json({
      message: "Doctor profile updated",
      doctor: doctorResponse(doctor, "own"),
    });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    return sessionStoreError(error) || jsonError("Unable to update doctor profile", 500);
  }
}
