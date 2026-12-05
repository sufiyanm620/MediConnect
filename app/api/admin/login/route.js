import { NextResponse } from "next/server";
import { limitAuth } from "@/lib/auth-store";
import { createAdminToken, revokeAdminCookie } from "@/lib/admin-auth";
import { clearAuthCookie, getAuthSecret, setAuthCookie } from "@/lib/auth";
import { jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";
import { credentialRules, validatedFields } from "@/lib/validation";
import { operationEvent } from "@/lib/operations";

export async function POST(req) {
  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  let input;
  try {
    input = validatedFields(body, credentialRules);
  } catch {
    return jsonError("Invalid credentials format");
  }
  const email = normalizeEmail(input.email);

  const limited = await limitAuth("login", "admin", email);

  if (limited) return limited;
  const password = normalizeText(input.password);

  const ADMIN_EMAIL = normalizeEmail(process.env.ADMIN_EMAIL);
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
  const AUTH_SECRET = getAuthSecret();

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !AUTH_SECRET) {
    operationEvent("auth_operation_failed", { role: "admin", action: "login" });
    return jsonError("Unable to sign in", 503);
  }

  if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
    return jsonError("Invalid email or password", 401);
  }

  try {
    const token = await createAdminToken(email);
    const response = NextResponse.json({ message: "Login successful" });
    setAuthCookie(response, "adminToken", token);
    return response;
  } catch {
    operationEvent("admin_sessions_unavailable", { role: "admin" });
    return jsonError("Authentication temporarily unavailable", 503);
  }
}

export async function DELETE(req) {
  try {
    await revokeAdminCookie(req);
    const response = NextResponse.json({ message: "Logged out" });
    clearAuthCookie(response, "adminToken");
    return response;
  } catch {
    operationEvent("admin_sessions_unavailable", { role: "admin" });
    return jsonError("Authentication temporarily unavailable", 503);
  }
}
