import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import bcrypt from "bcryptjs";
import { createRoleToken, setAuthCookie } from "@/lib/auth";
import { jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

const MIN_PASSWORD_LENGTH = 6;

/* =========================
SIGNUP — CREATE ACCOUNT
========================= */
export async function POST(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const name = normalizeText(body.name);
    const email = normalizeEmail(body.email);
    const password = normalizeText(body.password);

    if (!name || !email || !password) {
      return jsonError("All fields are required");
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return jsonError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }

    const db = await connectDB();
    const users = db.collection("users");
    const user = await users.findOne({ email });

    if (user) {
      return jsonError("User already exists", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await users.createIndex({ email: 1 }, { unique: true });
    await users.insertOne({
      name,
      email,
      password: hashedPassword,
      createdAt: new Date(),
    });

    return NextResponse.json({
      message: "Signup successful",
    });
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError("User already exists", 409);
    }

    return jsonError("Signup failed", 500);
  }
}

/* =========================
LOGIN — VERIFY ACCOUNT
========================= */
export async function PUT(req) {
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
  const user = await db.collection("users").findOne({ email });

  if (!user) {
    return jsonError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(password, user.password);

  if (!valid) {
    return jsonError("Invalid email or password", 401);
  }

  const token = createRoleToken({
    role: "patient",
    id: user._id.toString(),
    email: user.email,
    name: user.name,
  });
  const response = NextResponse.json({
    message: "Login successful",
    token,
    email: user.email,
    name: user.name,
  });

  setAuthCookie(response, "patientToken", token);

  return response;
}
