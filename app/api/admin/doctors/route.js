import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/api";
import { connectDB } from "@/lib/mongodb";
import { doctorResponse, doctorStateFields, publicDoctorFields } from "@/lib/response-fields";
import Doctor from "@/models/Doctor";

export async function GET(req) {
  try {
    if (!(await verifyAdminRequest(req))) return jsonError("Admin access required", 401);
    await connectDB();
    const doctors = await Doctor.find().select([...publicDoctorFields, ...doctorStateFields].join(" "))
      .sort({ createdAt: -1, name: 1 }).lean();
    return NextResponse.json(doctors.map((doctor) => doctorResponse(doctor, "admin")));
  } catch {
    return jsonError("Unable to fetch doctors", 500);
  }
}
