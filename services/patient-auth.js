import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { limitAuth } from "@/lib/auth-store";
import { createToken, setAuthCookie } from "@/lib/auth";
import { isValidEmail, jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";
import { connectDB } from "@/lib/mongodb";
import { accountFields, pickFields } from "@/lib/response-fields";
import User from "@/models/User";

export async function registerPatient(req, message) {
  try {
    const body = await readJson(req);
    if (!body) return jsonError("Invalid request body");
    const name = normalizeText(body.name);
    const email = normalizeEmail(body.email);
    const limited = await limitAuth("signup", "patient", email);
    if (limited) return limited;
    const password = normalizeText(body.password);
    if (!name || !email || !password) return jsonError("All fields are required");
    if (!isValidEmail(email)) return jsonError("Valid email is required");
    if (password.length < 6) return jsonError("Password must be at least 6 characters");

    await connectDB();
    if (await User.exists({ email })) return jsonError("User already exists", 409);
    await User.create({ name, email, password: await bcrypt.hash(password, 10) });
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    if (error?.code === 11000) return jsonError("User already exists", 409);
    return jsonError("Signup failed", 500);
  }
}

export async function loginPatient(req, legacy = false) {
  try {
    const body = await readJson(req);
    if (!body) return jsonError("Invalid request body");
    const email = normalizeEmail(body.email);
    const limited = await limitAuth("login", "patient", email);
    if (limited) return limited;
    const password = normalizeText(body.password);
    if (!email || !password) return jsonError("Email and password are required");
    if (!isValidEmail(email)) return jsonError("Valid email is required");

    await connectDB();
    const user = await User.findOne({ email }).select("+password");
    if (!user?.password || !(await bcrypt.compare(password, user.password))) {
      return jsonError("Invalid email or password", 401);
    }
    const response = NextResponse.json({ message: "Login successful", user: pickFields(user, accountFields),
      ...(legacy && { email: user.email, name: user.name }) });
    setAuthCookie(response, "patientToken", createToken(user));
    return response;
  } catch {
    console.warn("[auth] patient_login_failed");
    return jsonError("Unable to sign in", 500);
  }
}
