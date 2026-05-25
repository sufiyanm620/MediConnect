import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { verifyToken } from "@/lib/auth";
import { cleanObject, jsonError, normalizeText, readJson, serializeMongoDocument } from "@/lib/api";

const profileFields = [
  "name",
  "phone",
  "gender",
  "bloodGroup",
  "dob",
  "address",
  "medicalHistory",
  "image",
];

function withoutPassword(user) {
  if (!user) return null;

  const safeUser = user.toObject ? user.toObject() : { ...user };
  delete safeUser.password;
  return safeUser;
}

export async function GET(req) {
  try {
    const patient = verifyToken(req);

    if (!patient) {
      return jsonError("Authentication required", 401);
    }

    await connectDB();
    const user = await User.findById(patient.id).select("-password").lean();

    if (!user) {
      return jsonError("Profile not found", 404);
    }

    return NextResponse.json(serializeMongoDocument(user));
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

    const updates = cleanObject(body, profileFields);

    if (updates.name !== undefined && !normalizeText(updates.name)) {
      return jsonError("Name is required");
    }

    await connectDB();
    const user = await User.findByIdAndUpdate(patient.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      return jsonError("Profile not found", 404);
    }

    return NextResponse.json({
      message: "Profile updated",
      profile: serializeMongoDocument(withoutPassword(user)),
    });
  } catch {
    return jsonError("Unable to update profile", 500);
  }
}
