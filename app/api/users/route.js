import { NextResponse } from "next/server";
import { accountFields, pickFields } from "@/lib/response-fields";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { clearAuthCookie } from "@/lib/auth";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { findPage, pageResult, PageInputError, readPage } from "@/lib/pagination";
import { jsonError } from "@/lib/api";
import { loginPatient, registerPatient } from "@/services/patient-auth";

export async function GET(req) {
  try {
    if (!(await verifyAdminRequest(req))) {
      return jsonError("Admin access required", 401);
    }

    await connectDB();

    const page = readPage(new URL(req.url).searchParams, "admin-patients");
    const { items, headers } = pageResult(await findPage(User, {}, accountFields, page), page, (row) => pickFields(row, accountFields));
    return NextResponse.json(items, { headers });
  } catch (error) {
    if (error instanceof PageInputError) return jsonError(error.message);
    return jsonError("Unable to fetch users", 500);
  }
}

export async function POST(req) {
  return registerPatient(req, "Signup successful");
}

export async function PUT(req) {
  return loginPatient(req, true);
}

export async function DELETE() {
  const response = NextResponse.json({ message: "Logged out" });

  clearAuthCookie(response, "patientToken");

  return response;
}
