import { connectDB } from "@/lib/mongodb";
import { accountFields, pickFields } from "@/lib/response-fields";
import { limitAuth } from "@/lib/auth-store";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import User from "@/models/User";
import { createToken, setAuthCookie } from "@/lib/auth";
import { isValidEmail, jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

export async function POST(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const email = normalizeEmail(body.email);

    const limited = await limitAuth("login", "patient", email);

    if (limited) return limited;
    const password = normalizeText(body.password);

    if (!email || !password) {
      return jsonError("Email and password are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    await connectDB();

    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      return jsonError("Invalid email or password", 401);
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return jsonError("Invalid email or password", 401);
    }

    const token = createToken(user);
    const response = NextResponse.json({
      message: "Login successful",

      user: pickFields(user, accountFields),
    });

    setAuthCookie(response, "patientToken", token);

    return response;
  } catch {
    console.warn("[auth] patient_login_failed");
    return jsonError("Unable to sign in", 500);
  }
}
