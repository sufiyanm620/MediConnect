import { NextResponse } from "next/server";
import { patientProfileFields, pickFields } from "@/lib/response-fields";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { verifyToken } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { InputError, patientProfileRules, validatedFields } from "@/lib/validation";


export async function GET(req) {
  try {
    const patient = verifyToken(req);

    if (!patient) {
      return jsonError("Authentication required", 401);
    }

    await connectDB();
    const user = await User.findById(patient.id).select(patientProfileFields.join(" ")).lean();

    if (!user) {
      return jsonError("Profile not found", 404);
    }

    return NextResponse.json(pickFields(user, patientProfileFields));
  } catch {
    return jsonError("Unable to fetch profile", 500);
  }
}

export async function PATCH(req) {
  try {
    const patient = verifyToken(req);

    if (!patient) {
      return jsonError("Authentication required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const updates = validatedFields(body, patientProfileRules);

    await connectDB();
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
    return jsonError("Unable to update profile", 500);
  }
}
