import { NextResponse } from "next/server";
import { createAdminToken } from "@/lib/admin-auth";
import { getAuthSecret, setAuthCookie } from "@/lib/auth";
import { jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";

export async function POST(req) {
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const email = normalizeEmail(body.email);
  const password = normalizeText(body.password);

  const ADMIN_EMAIL = normalizeEmail(process.env.ADMIN_EMAIL);
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
  const AUTH_SECRET = getAuthSecret();

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !AUTH_SECRET) {
    return jsonError("Admin authentication is not configured", 500);
  }

  if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
    return jsonError("Invalid admin credentials", 401);
  }

  const token = createAdminToken(email);
  const response = NextResponse.json({ token });

  setAuthCookie(response, "adminToken", token);

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  response.cookies.delete("adminToken");

  return response;
}
