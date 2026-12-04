import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPageRole, rolePages } from "@/lib/role-routing";

type Role = keyof typeof rolePages;

function base64UrlToBytes(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);

  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlToString(value: string) {
  return new TextDecoder().decode(base64UrlToBytes(value));
}

async function verifyJwtRole(token: string | undefined, role: Role) {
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
  url.search = "";
  url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);

  const response = NextResponse.redirect(url);
  response.cookies.delete(cookie);

  return response;
}

export async function middleware(req: NextRequest) {
  const role = getPageRole(req.nextUrl.pathname);
  if (role) {
    const cookie = `${role}Token`;
    if (!(await verifyJwtRole(req.cookies.get(cookie)?.value, role))) {
      return redirectToLogin(req, rolePages[role].login, cookie);
    }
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
    "/appointments/:path*",
    "/my-appointments/:path*",
    "/profile/:path*",
    "/dashboard/:path*",
  ],
};
