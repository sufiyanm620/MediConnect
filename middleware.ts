import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPageRole, rolePages } from "@/lib/role-routing";
import { clearAuthCookie, isAllowedMutation, verifyCookieRole } from "@/lib/auth";
import { isActiveAdminSession } from "@/lib/admin-auth";
import { isActiveAccountSession } from "@/lib/account-sessions";
import { getDoctorSessionState } from "@/lib/doctor-access";

function privatePage() {
  return NextResponse.next({ headers: { "Cache-Control": "private, no-store" } });
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    if (!isAllowedMutation(req)) {
      return NextResponse.json({ error: "Request origin is not allowed" }, {
        status: 403,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return NextResponse.next();
  }

  const role = getPageRole(pathname);
  if (!role) return NextResponse.next();
  const session = verifyCookieRole(req, role);
  if (session && role === "admin" && await isActiveAdminSession(session)) return privatePage();
  if (session && role !== "admin") {
    try {
      if (await isActiveAccountSession(session)) {
        if (role === "patient") return privatePage();
        const doctor = await getDoctorSessionState(session);
        if (doctor) {
          if (doctor.verificationStatus === "pending" &&
              !["/doctor/profile", "/doctors/profile"].includes(pathname.replace(/\/+$/, ""))) {
            const response = NextResponse.redirect(new URL("/doctors/profile", req.url));
            response.headers.set("Cache-Control", "private, no-store");
            return response;
          }
          return privatePage();
        }
      }
    } catch {
      return new NextResponse("Unable to verify session", {
        status: 503, headers: { "Cache-Control": "private, no-store" },
      });
    }
  }

  // Next requires an absolute URL here and relativizes it against the original
  // server request. nextUrl can normalize loopback hosts to localhost.
  const url = new URL(rolePages[role].login, req.url);
  url.searchParams.set("next", `${pathname}${search}`);
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  clearAuthCookie(response, `${role}Token`);
  return response;
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/api/:path*",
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
