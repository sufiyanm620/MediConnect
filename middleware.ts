import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const protectedRoutes = [
  { prefix: "/admin", login: "/admin/login", cookie: "adminToken" },
  { prefix: "/doctor", login: "/doctor/login", cookie: "doctorToken" },
  { prefix: "/doctors/dashboard", login: "/doctor/login", cookie: "doctorToken" },
  { prefix: "/doctors/appointments", login: "/doctor/login", cookie: "doctorToken" },
  { prefix: "/doctors/profile", login: "/doctor/login", cookie: "doctorToken" },
  { prefix: "/appointments", login: "/login", cookie: "patientToken" },
  { prefix: "/my-appointments", login: "/login", cookie: "patientToken" },
  { prefix: "/profile", login: "/login", cookie: "patientToken" },
  { prefix: "/dashboard", login: "/login", cookie: "patientToken" },
];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isBookingRoute = pathname.startsWith("/doctors/") && pathname.endsWith("/book");

  if (isBookingRoute && !req.cookies.get("patientToken")?.value) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  const matched = protectedRoutes.find(
    (route) => pathname.startsWith(route.prefix) && pathname !== route.login
  );

  if (!matched) {
    return NextResponse.next();
  }

  if (!req.cookies.get(matched.cookie)?.value) {
    const url = req.nextUrl.clone();
    url.pathname = matched.login;
    url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(url);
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
