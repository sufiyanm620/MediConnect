import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { verifyCookieRole } from "@/lib/auth";
import { isActiveAdminSession } from "@/lib/admin-auth";
import { isActiveAccountSession, sessionStoreError } from "@/lib/account-sessions";
import { connectDB } from "@/lib/mongodb";
import { roles } from "@/lib/role-routing";
import { getDoctorSessionState } from "@/lib/doctor-access";
import User from "@/models/User";

export async function GET(req) {
  const params = new URL(req.url).searchParams.getAll("role");
  if (params.length > 1 || (params.length && !roles.includes(params[0]))) {
    return jsonError("Invalid session role");
  }
  if (req.headers.has("authorization")) return jsonError("Browser session required", 401);

  try {
    const available = params.length ? params : ["admin", "doctor", "patient"];
    let role = null;
    for (const expected of available) {
      const session = verifyCookieRole(req, expected);
      if (!session) continue;
      if (expected === "admin") {
        if (!(await isActiveAdminSession(session))) continue;
      } else {
        if (!(await isActiveAccountSession(session))) continue;
        if (expected === "doctor") {
          if (!(await getDoctorSessionState(session))) continue;
        } else {
          await connectDB();
          if (!(await User.exists({ _id: session.id }))) continue;
        }
      }
      role = expected;
      break;
    }
    return NextResponse.json({ role }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return sessionStoreError(error) || jsonError("Unable to check session", 503);
  }
}
