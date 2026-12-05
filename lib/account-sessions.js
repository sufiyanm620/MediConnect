import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { clearAuthCookie, createRoleToken, hasRoleCookies, TOKEN_MAX_AGE, verifyRoleRequest } from "@/lib/auth";
import { accountSessionCollection, authCollection, isSessionId } from "@/lib/auth-store";
import { jsonError } from "@/lib/api";
import { operationEvent } from "@/lib/operations";

const roles = new Set(["patient", "doctor"]);
const durable = { writeConcern: { w: "majority" }, timeoutMS: 5000 };

class AccountSessionsUnavailable extends Error {}

export function sessionStoreError(error) {
  return error instanceof AccountSessionsUnavailable
    ? jsonError("Authentication temporarily unavailable", 503) : null;
}

function sessionKey(session) {
  if (!roles.has(session?.role) || !isSessionId(session.jti)) return null;
  return { _id: session.jti, role: session.role, accountId: session.id };
}

async function withSessionStore(role, fn) {
  try {
    return await fn(await authCollection(accountSessionCollection));
  } catch {
    operationEvent("account_sessions_unavailable", { role });
    throw new AccountSessionsUnavailable();
  }
}

export async function createAccountToken(role, account) {
  if (!roles.has(role)) throw new Error("Unsupported account session role");
  const id = account._id.toString();
  const iat = Math.floor(Date.now() / 1000);
  const jti = randomUUID();
  const token = createRoleToken({ role, id, email: account.email, jti, iat,
    ...(role === "doctor" && { sessionVersion: account.sessionVersion ?? 0 }),
  });
  await withSessionStore(role, (sessions) => sessions.insertOne({
    _id: jti, role, accountId: id, expiresAt: new Date((iat + TOKEN_MAX_AGE) * 1000),
  }, durable));
  return token;
}

export async function isActiveAccountSession(session) {
  const key = sessionKey(session);
  if (!key) return false;
  return withSessionStore(session.role, async (sessions) => Boolean(await sessions.findOne({
    ...key, expiresAt: { $gt: new Date() },
  }, { projection: { _id: 1 }, readPreference: "primary", readConcern: { level: "majority" }, timeoutMS: 5000 })));
}

export async function getAccountRequestSession(req, role) {
  const session = verifyRoleRequest(req, role);
  return await isActiveAccountSession(session) ? session : null;
}

export async function logoutAccountSession(req, role) {
  if (req.headers.has("authorization") && hasRoleCookies(req)) {
    return jsonError("Use a cookie or bearer token, not both", 400);
  }
  const key = sessionKey(verifyRoleRequest(req, role));
  try {
    if (key) await withSessionStore(role, (sessions) => sessions.deleteOne(key, durable));
    const response = NextResponse.json({ message: "Logged out" });
    clearAuthCookie(response, `${role}Token`);
    return response;
  } catch (error) {
    return sessionStoreError(error) || jsonError("Unable to sign out", 500);
  }
}
