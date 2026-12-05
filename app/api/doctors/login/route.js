import { NextResponse } from "next/server";
import { accountFields, pickFields } from "@/lib/response-fields";
import { limitAuth } from "@/lib/auth-store";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { clearAuthCookie, createRoleToken, setAuthCookie } from "@/lib/auth";
import Doctor from "@/models/Doctor";
import {
  isValidEmail,
  jsonError,
  normalizeEmail,
  readJson,

} from "@/lib/api";


export async function POST(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const email = normalizeEmail(body.email);

    const limited = await limitAuth("login", "doctor", email);

    if (limited) return limited;
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return jsonError("Email and password are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    await connectDB();
    const doctor = await Doctor.findOne({ email }).select("+password");

    if (!doctor || !doctor.password) {
      return jsonError("Invalid email or password", 401);
    }

    const valid = await bcrypt.compare(password, doctor.password);

    if (!valid) {
      return jsonError("Invalid email or password", 401);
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

      doctor: pickFields(doctor, accountFields),
    });

    setAuthCookie(response, "doctorToken", token);

    return response;
  } catch {
    console.warn("[auth] doctor_login_failed");
    return jsonError("Unable to sign in", 500);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  clearAuthCookie(response, "doctorToken");

  return response;
}
