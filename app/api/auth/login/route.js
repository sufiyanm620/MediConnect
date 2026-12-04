import { connectDB } from "@/lib/mongodb";
import { limitAuth } from "@/lib/auth-rate-limit";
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

    const limited = limitAuth("login", "patient", email);

    if (limited) return limited;
    const password = normalizeText(body.password);

    if (!email || !password) {
      return jsonError("Email and password are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    await connectDB();

    const user = await User.findOne({ email });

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

      user: {
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
      },
    });

    setAuthCookie(response, "patientToken", token);

    return response;
  } catch {
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
