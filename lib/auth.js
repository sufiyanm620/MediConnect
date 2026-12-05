import jwt from "jsonwebtoken";
import { roles } from "./role-routing.js";

export const TOKEN_MAX_AGE = 60 * 60 * 24 * 7;
const objectId = /^[0-9a-f]{24}$/i;

export function getAuthSecret() {
  return process.env.AUTH_SECRET || process.env.ADMIN_SECRET;
}

export function createRoleToken(payload) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("AUTH_SECRET or ADMIN_SECRET is not configured");
  }

  return jwt.sign(payload, secret, { algorithm: "HS256", expiresIn: TOKEN_MAX_AGE });
}

export function createToken(user) {
  return createRoleToken({
    role: "patient",
    id: user._id.toString(),
    email: user.email,
    name: user.name,
  });
}

export function readToken(req, cookieName) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== null) {
    if (hasRoleCookies(req)) return "";
    return /^Bearer ([^\s,]+)$/i.exec(authHeader)?.[1] || "";
  }
  return req.cookies.get(cookieName)?.value || "";
}

function verifyRoleToken(token, role) {
  const secret = getAuthSecret();
  if (!secret || !token || !roles.includes(role)) return null;

  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"], maxAge: TOKEN_MAX_AGE });
    if (payload?.role !== role || !Number.isSafeInteger(payload.exp) ||
        !Number.isSafeInteger(payload.iat) || payload.iat > Math.floor(Date.now() / 1000) ||
        typeof payload.email !== "string" || !payload.email) return null;
    if (role === "admin") {
      if (payload.email !== process.env.ADMIN_EMAIL?.trim().toLowerCase()) return null;
    } else if (typeof payload.id !== "string" || !objectId.test(payload.id)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function verifyCookieRole(req, role) {
  return verifyRoleToken(req.cookies.get(`${role}Token`)?.value, role);
}

export function verifyRoleRequest(req, role, cookieName = `${role}Token`) {
  return verifyRoleToken(readToken(req, cookieName), role);
}

export function verifyToken(req, cookieName = "patientToken") {
  return verifyRoleRequest(req, "patient", cookieName);
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    maxAge,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  };
}

export function setAuthCookie(response, name, token) {
  response.cookies.set(name, token, cookieOptions(TOKEN_MAX_AGE));
}

export function clearAuthCookie(response, name) {
  response.cookies.set(name, "", cookieOptions(0));
}

function hasRoleCookies(req) {
  return roles.some((role) => req.cookies.has(`${role}Token`));
}

export function isAllowedMutation(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  // Next can use its bind hostname in nextUrl when the incoming Host is different.
  const acceptedOrigin = process.env.AUTH_ALLOWED_ORIGIN ||
    (host ? `${req.nextUrl.protocol}//${host.toLowerCase()}` : req.nextUrl.origin);
  if (origin !== null) return origin === acceptedOrigin;
  return site === "same-origin" || !hasRoleCookies(req);
}
