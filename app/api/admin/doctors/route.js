import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/api";
import { connectDB } from "@/lib/mongodb";
import { listDoctors } from "@/services/doctor-directory";
import { PageInputError } from "@/lib/pagination";

export async function GET(req) {
  try {
    if (!(await verifyAdminRequest(req))) return jsonError("Admin access required", 401);
    await connectDB();
    const { items, headers } = await listDoctors(new URL(req.url).searchParams, true);
    return NextResponse.json(items, { headers });
  } catch (error) {
    if (error instanceof PageInputError) return jsonError(error.message);
    return jsonError("Unable to fetch doctors", 500);
  }
}
