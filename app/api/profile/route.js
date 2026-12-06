import { NextResponse } from "next/server";
import { patientProfileFields, pickFields } from "@/lib/response-fields";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { getAccountRequestSession, sessionStoreError } from "@/lib/account-sessions";
import { jsonError, readJson } from "@/lib/api";
import { InputError, patientProfileRules, validatedFields } from "@/lib/validation";


export async function GET(req) {
  try {
    const patient = await getAccountRequestSession(req, "patient");

    if (!patient) {
      return jsonError("Authentication required", 401);
    }

    await connectDB();
    const user = await User.findById(patient.id).select(patientProfileFields.join(" ")).lean();

    if (!user) {
      return jsonError("Profile not found", 404);
    }

    return NextResponse.json(pickFields(user, patientProfileFields));
  } catch (error) {
    return sessionStoreError(error) || jsonError("Unable to fetch profile", 500);
  }
}

export async function PATCH(req) {
  try {
    const patient = await getAccountRequestSession(req, "patient");

    if (!patient) {
      return jsonError("Authentication required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const { image, ...updates } = validatedFields(body, patientProfileRules);

    await connectDB();
    if (image !== undefined) {
      const current = await User.findById(patient.id).select("image").lean();
      if (!current) return jsonError("Profile not found", 404);
      if (image !== (current.image || "")) return jsonError("Patient photo updates are unavailable.", 403);
    }
    const user = await User.findByIdAndUpdate(patient.id, { $set: updates }, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      return jsonError("Profile not found", 404);
    }

    return NextResponse.json({
      message: "Profile updated",
      profile: pickFields(user, patientProfileFields),
    });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    return sessionStoreError(error) || jsonError("Unable to update profile", 500);
  }
}
