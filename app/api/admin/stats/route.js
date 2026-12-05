import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyAdminRequest } from "@/lib/admin-auth";
import Doctor from "@/models/Doctor";
import Appointment from "@/models/Appointment";
import User from "@/models/User";
import { jsonError } from "@/lib/api";
import { adminAppointmentFields, pickFields } from "@/lib/response-fields";

export async function GET(req) {
  try {
    if (!(await verifyAdminRequest(req))) {
      return jsonError("Admin access required", 401);
    }

    await connectDB();

    const visible = { archivedAt: { $exists: false } };
    const [doctors, appointments, patients, latestBookings] = await Promise.all([
      Doctor.countDocuments({}).hint("_id_"),
      Appointment.countDocuments(visible),
      User.countDocuments({}).hint("_id_"),
      Appointment.find(visible).select(adminAppointmentFields.join(" ")).sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
    ]);

    return NextResponse.json({
      doctors,
      appointments,
      patients,
      users: patients,
      latestBookings: latestBookings.map((booking) => pickFields(booking, adminAppointmentFields)),
    });
  } catch {
    return jsonError("Unable to fetch stats", 500);
  }
}
