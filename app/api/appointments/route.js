import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import Appointment from "@/models/Appointment";
import Doctor from "@/models/Doctor";
import { doctors as defaultDoctors } from "@/lib/doctors";
import { appointmentTimeSlots, isPastDate } from "@/lib/appointment-slots";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { verifyRoleRequest, verifyToken } from "@/lib/auth";
import {
  appointmentStatuses,
  jsonError,
  normalizeEmail,
  normalizeText,
  readJson,
  serializeMongoDocuments,
} from "@/lib/api";

function serialize(document) {
  return serializeMongoDocuments(document);
}

const activeBookingStatuses = ["pending", "approved"];

function canMoveStatus(currentStatus, nextStatus, actor) {
  if (actor === "patient") {
    return nextStatus === "cancelled" && ["pending", "approved"].includes(currentStatus);
  }

  if (nextStatus === "approved" || nextStatus === "rejected") {
    return currentStatus === "pending";
  }

  if (nextStatus === "completed") {
    return currentStatus === "approved";
  }

  if (nextStatus === "cancelled") {
    return ["pending", "approved"].includes(currentStatus);
  }

  return false;
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedEmail = normalizeEmail(searchParams.get("email"));
    const slotDoctor = normalizeText(searchParams.get("slotDoctor"));
    const slotDate = normalizeText(searchParams.get("slotDate"));
    const patient = verifyToken(req);
    const doctor = verifyRoleRequest(req, "doctor", "doctorToken");
    const isAdmin = verifyAdminRequest(req);

    if (!patient && !doctor && !isAdmin) {
      return jsonError("Authentication required", 401);
    }

    await connectDB();

    if (slotDoctor && slotDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
        return jsonError("Invalid slot date");
      }

      const booked = await Appointment.find({
        doctor: slotDoctor,
        status: { $in: activeBookingStatuses },
        $and: [
          { $or: [{ appointmentDate: slotDate }, { date: slotDate }] },
        ],
      })
        .select("appointmentTime time status")
        .lean();

      return NextResponse.json({
        bookedSlots: booked.map((item) => item.appointmentTime || item.time),
      });
    }

    const query = patient
      ? { $or: [{ patientId: patient.id }, { userId: patient.id }, { email: patient.email }] }
      : doctor
      ? {
          $or: [{ doctorId: doctor.id }, { doctorEmail: doctor.email }, { doctor: doctor.name }],
        }
      : requestedEmail
      ? { email: requestedEmail }
      : {};

    const appointments = await Appointment.find(query).sort({ createdAt: -1 }).lean();

    return NextResponse.json(serialize(appointments));
  } catch {
    return jsonError("Unable to fetch appointments", 500);
  }
}

export async function POST(req) {
  try {
    const patient = verifyToken(req);

    if (!patient) {
      return jsonError("Authentication required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const doctorName = normalizeText(body.doctor);
    const doctorId = normalizeText(body.doctorId);
    const name = normalizeText(body.name) || patient.name;
    const email = normalizeEmail(body.email) || patient.email;
    const date = normalizeText(body.appointmentDate || body.date);
    const time = normalizeText(body.appointmentTime || body.time);
    const symptoms = normalizeText(body.notes || body.symptoms);

    if (!doctorName || !name || !email || !date || !time || !symptoms) {
      return jsonError("All appointment fields are required");
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return jsonError("Appointment date must use YYYY-MM-DD format");
    }

    if (isPastDate(date)) {
      return jsonError("Cannot book appointments in the past");
    }

    if (!appointmentTimeSlots.includes(time)) {
      return jsonError("Invalid appointment time slot");
    }

    if (email !== patient.email) {
      return jsonError("Cannot book for another account", 403);
    }

    await connectDB();

    const doctor = doctorId && mongoose.Types.ObjectId.isValid(doctorId)
      ? await Doctor.findById(doctorId)
      : await Doctor.findOne({ name: doctorName });
    const fallbackDoctor = defaultDoctors.find((item) => item.name === doctorName);
    const availability = doctor?.availability || fallbackDoctor?.availability;

    if (!doctor && !fallbackDoctor) {
      return jsonError("Doctor not found", 404);
    }

    if (availability && availability !== "Available") {
      return jsonError("Doctor is not available for booking", 409);
    }

    const doctorFilters = [{ doctor: doctor?.name || doctorName }];

    if (doctor?._id) {
      doctorFilters.push({ doctorId: doctor._id.toString() });
    }

    const duplicate = await Appointment.findOne({
      status: { $in: activeBookingStatuses },
      $or: doctorFilters,
      $and: [
        { $or: [{ appointmentDate: date }, { date }] },
        { $or: [{ appointmentTime: time }, { time }] },
      ],
    }).lean();

    if (duplicate) {
      return jsonError("This appointment slot is already booked", 409);
    }

    const appointment = await Appointment.create({
      patientId: patient.id,
      userId: patient.id,
      doctor: doctor?.name || fallbackDoctor?.name || doctorName,
      doctorId: doctor?._id?.toString() || doctorId,
      doctorEmail: doctor?.email || "",
      name,
      email,
      date,
      time,
      appointmentDate: date,
      appointmentTime: time,
      fees: normalizeText(body.fees) || doctor?.fees || fallbackDoctor?.fees || "$50",
      notes: symptoms,
      symptoms,
      status: "pending",
    });

    return NextResponse.json(
      {
        message: "Appointment booked successfully",
        id: appointment._id.toString(),
      },
      { status: 201 }
    );
  } catch {
    return jsonError("Unable to create appointment", 500);
  }
}

export async function PATCH(req) {
  try {
    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const id = normalizeText(body.id);
    const status = normalizeText(body.status);

    if (!id || !status) {
      return jsonError("Appointment id and status are required");
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Invalid appointment id");
    }

    if (!appointmentStatuses.has(status)) {
      return jsonError("Invalid appointment status");
    }

    const patient = verifyToken(req);
    const doctor = verifyRoleRequest(req, "doctor", "doctorToken");
    const isAdmin = verifyAdminRequest(req);

    if (!patient && !doctor && !isAdmin) {
      return jsonError("Authentication required", 401);
    }

    await connectDB();

    const filter = patient
      ? {
          _id: id,
          $or: [{ patientId: patient.id }, { userId: patient.id }, { email: patient.email }],
        }
      : doctor
      ? {
          _id: id,
          $or: [{ doctorId: doctor.id }, { doctorEmail: doctor.email }, { doctor: doctor.name }],
        }
      : { _id: id };

    const currentAppointment = await Appointment.findOne(filter);

    if (!currentAppointment) {
      return jsonError("Appointment not found", 404);
    }

    const actor = patient ? "patient" : doctor ? "doctor" : "admin";

    if (!canMoveStatus(currentAppointment.status, status, actor)) {
      return jsonError("Invalid appointment status transition", 409);
    }

    currentAppointment.status = status;
    await currentAppointment.save();

    return NextResponse.json({
      message: "Appointment updated",
      appointment: serializeMongoDocuments([currentAppointment.toObject()])[0],
    });
  } catch {
    return jsonError("Unable to update appointment", 500);
  }
}

export async function DELETE(req) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const id = normalizeText(body.id);

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Valid appointment id is required");
    }

    await connectDB();
    const result = await Appointment.deleteOne({ _id: id });

    if (result.deletedCount === 0) {
      return jsonError("Appointment not found", 404);
    }

    return NextResponse.json({ message: "Deleted" });
  } catch {
    return jsonError("Unable to delete appointment", 500);
  }
}
