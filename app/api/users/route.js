import { NextResponse } from "next/server";
import { limitAuth } from "@/lib/auth-rate-limit";
import { connectDB } from "@/lib/mongodb";
import bcrypt from "bcryptjs";
import User from "@/models/User";
import { clearAuthCookie, createToken, setAuthCookie } from "@/lib/auth";
import { verifyAdminRequest } from "@/lib/admin-auth";
import {
  isValidEmail,
  jsonError,
  normalizeEmail,
  normalizeText,
  readJson,
} from "@/lib/api";

const MIN_PASSWORD_LENGTH = 6;

function safeUser(user) {
  return {
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export async function GET(req) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    await connectDB();

    const users = await User.find({})
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json(
      users.map((user) => ({
        ...user,
        _id: user._id.toString(),
      }))
    );
  } catch {
    return jsonError("Unable to fetch users", 500);
  }
}

export async function POST(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const name = normalizeText(body.name);
    const email = normalizeEmail(body.email);
    const limited = limitAuth("signup", "patient", email);
    if (limited) return limited;
    const password = normalizeText(body.password);

    if (!name || !email || !password) {
      return jsonError("All fields are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return jsonError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
      );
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

    return NextResponse.json(
      { message: "Signup successful" },
      { status: 201 }
    );
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError("User already exists", 409);
    }

    return jsonError("Signup failed", 500);
  }
}

export async function PUT(req) {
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

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return jsonError("Invalid email or password", 401);
    }

    const token = createToken(user);

    const response = NextResponse.json({
      message: "Login successful",

      email: user.email,
      name: user.name,
      user: safeUser(user),
    });

    setAuthCookie(response, "patientToken", token);

    return response;
  } catch {
    return jsonError("Login failed", 500);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  clearAuthCookie(response, "patientToken");

  return response;
}
