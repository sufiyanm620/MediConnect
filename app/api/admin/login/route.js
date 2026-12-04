import { NextResponse } from "next/server";
import { limitAuth } from "@/lib/auth-rate-limit";
import { createAdminToken } from "@/lib/admin-auth";
import { clearAuthCookie, getAuthSecret, setAuthCookie } from "@/lib/auth";
import { jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

export async function POST(req) {
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const email = normalizeEmail(body.email);

  const limited = limitAuth("login", "admin", email);

  if (limited) return limited;
  const password = normalizeText(body.password);

  const ADMIN_EMAIL = normalizeEmail(process.env.ADMIN_EMAIL);
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
  const AUTH_SECRET = getAuthSecret();

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !AUTH_SECRET) {
    console.warn("[auth] admin_login_unavailable");
    return jsonError("Unable to sign in", 503);
  }

  if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
    return jsonError("Invalid email or password", 401);
  }

  const token = createAdminToken(email);
  const response = NextResponse.json({ message: "Login successful" });

  setAuthCookie(response, "adminToken", token);

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  clearAuthCookie(response, "adminToken");

  return response;
}
