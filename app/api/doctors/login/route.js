import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { createRoleToken, setAuthCookie } from "@/lib/auth";
import { jsonError, normalizeEmail, normalizeText, readJson, serializeMongoDocument } from "@/lib/api";

export async function POST(req) {
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const email = normalizeEmail(body.email);
  const password = normalizeText(body.password);

  if (!email || !password) {
    return jsonError("Email and password are required");
  }

  const db = await connectDB();
  const doctor = await db.collection("doctors").findOne({ email });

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
    email: doctor.email,
    name: doctor.name,
  });
  const safeDoctor = { ...doctor };
  delete safeDoctor.password;
  const response = NextResponse.json({
    message: "Login successful",
    token,
    doctor: serializeMongoDocument(safeDoctor),
  });

  setAuthCookie(response, "doctorToken", token);

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  response.cookies.delete("doctorToken");

  return response;
}
