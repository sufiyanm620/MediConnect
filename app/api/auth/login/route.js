import { connectDB } from "../../../../lib/mongodb";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

export async function POST(req) {
  try {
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

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return jsonError("Invalid email or password", 401);
    }

    return NextResponse.json({
      message: "Login successful",
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
