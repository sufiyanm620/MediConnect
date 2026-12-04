import jwt from "jsonwebtoken";
import { roles } from "./role-routing.js";

const TOKEN_MAX_AGE = 60 * 60 * 24 * 7;

export function getAuthSecret() {
  return process.env.AUTH_SECRET || process.env.ADMIN_SECRET;
}

export function createRoleToken(payload) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("AUTH_SECRET or ADMIN_SECRET is not configured");
  }

  return jwt.sign(payload, secret, { expiresIn: "7d" });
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
    if (roles.some((role) => req.cookies.has(`${role}Token`))) return "";
    return /^Bearer ([^\s,]+)$/i.exec(authHeader)?.[1] || "";
  }
  return req.cookies.get(cookieName)?.value || "";
}

export function verifyRoleRequest(req, role, cookieName = `${role}Token`) {
  const secret = getAuthSecret();

  if (!secret) {
    return null;
  }

  const token = readToken(req, cookieName);

  if (!token) {
    return null;
  }

  try {
    const payload = jwt.verify(token, secret);

    if (payload?.role !== role) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function verifyToken(req, cookieName = "patientToken") {
  return verifyRoleRequest(req, "patient", cookieName);
}

export function setAuthCookie(response, name, token) {
  response.cookies.set(name, token, {
    httpOnly: true,
    maxAge: TOKEN_MAX_AGE,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
