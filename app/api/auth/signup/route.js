import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import bcrypt from "bcryptjs";
import { jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

const MIN_PASSWORD_LENGTH = 6;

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

    const existingUser = await users.findOne({ email });

    if (existingUser) {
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

    return NextResponse.json({ message: "User created successfully" });
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError("User already exists", 409);
    }

    return NextResponse.json({ error: "Signup failed" }, { status: 500 });
  }
}
