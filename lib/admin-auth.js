import { randomUUID } from "node:crypto";
import { createRoleToken, TOKEN_MAX_AGE, verifyCookieRole, verifyRoleRequest } from "@/lib/auth";
import { authCollection } from "@/lib/auth-store";
import { operationEvent } from "@/lib/operations";

export async function createAdminToken(email) {
  const jti = randomUUID();
  const iat = Math.floor(Date.now() / 1000);
  const token = createRoleToken({ role: "admin", email, jti, iat });
  const sessions = await authCollection("admin_sessions");
  await sessions.insertOne({ _id: jti, expiresAt: new Date((iat + TOKEN_MAX_AGE) * 1000) });
  return token;
}

const sessionId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function isActiveAdminSession(session) {
  if (!session || typeof session.jti !== "string" || !sessionId.test(session.jti)) return false;
  try {
    const sessions = await authCollection("admin_sessions");
    return Boolean(await sessions.findOne({ _id: session.jti, expiresAt: { $gt: new Date() } }, { projection: { _id: 1 } }));
  } catch {
    operationEvent("admin_sessions_unavailable", { role: "admin" });
    return false;
  }
}

export async function getAdminRequestSession(req) {
  const session = verifyRoleRequest(req, "admin");
  return await isActiveAdminSession(session) ? session : null;
}

export async function verifyAdminRequest(req) {
  return Boolean(await getAdminRequestSession(req));
}

export async function revokeAdminCookie(req) {
  const session = verifyCookieRole(req, "admin");
  if (!session || typeof session.jti !== "string" || !sessionId.test(session.jti)) return;
  const sessions = await authCollection("admin_sessions");
  await sessions.deleteOne({ _id: session.jti });
}
