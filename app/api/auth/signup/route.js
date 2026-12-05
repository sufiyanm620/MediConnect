import { NextResponse } from "next/server";
import { limitAuth } from "@/lib/auth-store";
import { connectDB } from "@/lib/mongodb";
import bcrypt from "bcryptjs";
import User from "@/models/User";
import { isValidEmail, jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

const MIN_PASSWORD_LENGTH = 6;

export async function POST(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const name = normalizeText(body.name);
    const email = normalizeEmail(body.email);
    const limited = await limitAuth("signup", "patient", email);
    if (limited) return limited;
    const password = normalizeText(body.password);

    if (!name || !email || !password) {
      return jsonError("All fields are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return jsonError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }

    await connectDB();

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return jsonError("User already exists", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name,
      email,
      password: hashedPassword,
    });

    return NextResponse.json({ message: "User created successfully" }, { status: 201 });
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError("User already exists", 409);
    }

    return NextResponse.json({ error: "Signup failed" }, { status: 500 });
  }
}
