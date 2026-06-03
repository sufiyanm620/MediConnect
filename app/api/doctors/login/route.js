import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { createRoleToken, setAuthCookie } from "@/lib/auth";
import Doctor from "@/models/Doctor";
import {
  isValidEmail,
  jsonError,
  normalizeEmail,
  readJson,
  serializeMongoDocument,
} from "@/lib/api";

function withoutPassword(document) {
  if (!document) return null;

  const safeDocument = document.toObject ? document.toObject() : { ...document };
  delete safeDocument.password;
  return safeDocument;
}

export async function POST(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const email = normalizeEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return jsonError("Email and password are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    await connectDB();
    const doctor = await Doctor.findOne({ email });

    if (!doctor || !doctor.password) {
      return jsonError("Invalid doctor credentials", 401);
    }

    const valid = await bcrypt.compare(password, doctor.password);

    if (!valid) {
      return jsonError("Invalid doctor credentials", 401);
    }

    const token = createRoleToken({
      role: "doctor",
      id: doctor._id.toString(),
      doctorId: doctor._id.toString(),
      email: doctor.email,
      name: doctor.name,
    });
    const response = NextResponse.json({
      message: "Login successful",
      token,
      doctor: serializeMongoDocument(withoutPassword(doctor)),
    });

    setAuthCookie(response, "doctorToken", token);

    return response;
  } catch (error) {
    console.error("Doctor login failed:", error?.message || error);
    return jsonError("Doctor login failed", 500);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  response.cookies.delete("doctorToken");

  return response;
}
