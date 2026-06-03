import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const protectedRoutes = [
  { prefix: "/admin", login: "/admin/login", cookie: "adminToken", role: "admin" },
  { prefix: "/doctor", login: "/doctor/login", cookie: "doctorToken", role: "doctor" },
  { prefix: "/doctors/dashboard", login: "/doctor/login", cookie: "doctorToken", role: "doctor" },
  { prefix: "/doctors/appointments", login: "/doctor/login", cookie: "doctorToken", role: "doctor" },
  { prefix: "/doctors/profile", login: "/doctor/login", cookie: "doctorToken", role: "doctor" },
  { prefix: "/appointments", login: "/login", cookie: "patientToken", role: "patient" },
  { prefix: "/my-appointments", login: "/login", cookie: "patientToken", role: "patient" },
  { prefix: "/profile", login: "/login", cookie: "patientToken", role: "patient" },
  { prefix: "/dashboard", login: "/login", cookie: "patientToken", role: "patient" },
];

type ProtectedRoute = (typeof protectedRoutes)[number];

function base64UrlToBytes(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);

  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlToString(value: string) {
  return new TextDecoder().decode(base64UrlToBytes(value));
}

async function verifyJwtRole(token: string | undefined, role: ProtectedRoute["role"]) {
  const secret = process.env.AUTH_SECRET || process.env.ADMIN_SECRET;

  if (!token || !secret) {
    return false;
  }

  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");

  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    return false;
  }

  try {
    const header = JSON.parse(base64UrlToString(encodedHeader));

    if (header?.alg !== "HS256") {
      return false;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const verified = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlToBytes(encodedSignature),
      new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`)
    );

    if (!verified) {
      return false;
    }

    const payload = JSON.parse(base64UrlToString(encodedPayload));
    const now = Math.floor(Date.now() / 1000);

    return payload?.role === role && (!payload.exp || payload.exp > now);
  } catch {
    return false;
  }
}

function redirectToLogin(req: NextRequest, login: string, cookie: string) {
  const { pathname } = req.nextUrl;
  const url = req.nextUrl.clone();

  url.pathname = login;
  url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);

  const response = NextResponse.redirect(url);
  response.cookies.delete(cookie);

  return response;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isBookingRoute = pathname.startsWith("/doctors/") && pathname.endsWith("/book");

  if (pathname === "/doctor/signup") {
    return NextResponse.next();
  }

  if (
    isBookingRoute &&
    !(await verifyJwtRole(req.cookies.get("patientToken")?.value, "patient"))
  ) {
    return redirectToLogin(req, "/login", "patientToken");
  }

  const matched = protectedRoutes.find(
    (route) => pathname.startsWith(route.prefix) && pathname !== route.login
  );

  if (!matched) {
    return NextResponse.next();
  }

  if (!(await verifyJwtRole(req.cookies.get(matched.cookie)?.value, matched.role))) {
    return redirectToLogin(req, matched.login, matched.cookie);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/doctor/:path*",
    "/doctors/dashboard/:path*",
    "/doctors/appointments/:path*",
    "/doctors/profile/:path*",
    "/doctors/:slug/book",
    "/appointments",
    "/my-appointments/:path*",
    "/profile",
    "/dashboard/:path*",
  ],
};
