import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/api";

export async function GET(req) {
  if (!(await verifyAdminRequest(req))) return jsonError("Authentication required", 401);
  return NextResponse.json({ status: "ok" });
}
