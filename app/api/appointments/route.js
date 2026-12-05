import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import Appointment from "@/models/Appointment";
import Doctor from "@/models/Doctor";
import User from "@/models/User";
import { clinicClock, generateTimeSlots, isCalendarDate, isElapsedSlot, isPastDate, normalizeSlotTime } from "@/lib/appointment-slots";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { verifyRoleRequest, verifyToken } from "@/lib/auth";
import { roles } from "@/lib/role-routing";
import { activeBookingStatuses, buildBookingSlotKey, canonicalBookingSlot, hasSlotKeyIndex } from "@/lib/booking-slot";
import { appointmentFields, pickFields } from "@/lib/response-fields";
import { doctorOwnershipFilter, patientOwnershipFilter } from "@/lib/appointment-ownership";
import { doctorSessionFilter, getDoctorSessionState } from "@/lib/doctor-access";
import { DoctorOperationError, doctorTransaction, lockDoctor } from "@/lib/doctor-lifecycle";
import { canBookDoctor, publicDoctorFilter } from "@/lib/doctor-state";
import { appointmentPage, dashboardAppointments, doctorPatientPage, historyStatus, publicReviewSummary } from "@/services/appointment-reads";
import { PageInputError, readPage } from "@/lib/pagination";
import {
  appointmentStatuses,
  jsonError,
  normalizeEmail,
  normalizeText,
  readJson,
} from "@/lib/api";

let slotIndexCheck;

async function ensureSlotIndex() {
  slotIndexCheck ??= (async () => {
    await Appointment.init();
    if (!hasSlotKeyIndex(await Appointment.collection.listIndexes().toArray())) {
      throw new Error("Appointment slot index is unavailable");
    }
  })().catch((error) => {
    slotIndexCheck = undefined;
    throw error;
  });
  await slotIndexCheck;
}

async function slotsReady() {
  try {
    await ensureSlotIndex();
    return true;
  } catch {
    return false;
  }
}

function requestedRole(req) {
  const scopes = new URL(req.url).searchParams.getAll("scope");
  return scopes.length === 1 && roles.includes(scopes[0]) ? scopes[0] : null;
}

function appointmentFilter(actor, id) {
  if (actor === "patient") return patientOwnershipFilter(id);
  if (actor === "doctor") return doctorOwnershipFilter(id);
  return {};
}

async function accountExists(actor, session) {
  if (actor === "admin") return true;
  if (!mongoose.Types.ObjectId.isValid(session.id)) return false;
  if (actor === "doctor") {
    const doctor = await getDoctorSessionState(session);
    return Boolean(doctor && doctor.verificationStatus !== "pending");
  }
  return Boolean(await User.exists({ _id: session.id }));
}

function isActiveBookingStatus(status) {
  return activeBookingStatuses.includes(status);
}

function currentClinicClock() {
  return clinicClock(new Date(), process.env.CLINIC_TIMEZONE || undefined);
}

async function heldTimes(doctorId, date, exceptId, session = null) {
  const rows = await Appointment.find({
    doctorId,
    status: { $in: activeBookingStatuses },
    $or: [{ appointmentDate: date }, { date }],
    ...(exceptId && { _id: { $ne: exceptId } }),
  }).session(session).select("appointmentTime time").lean();
  return [...new Set(rows.flatMap((row) => [row.appointmentTime, row.time])
    .map(normalizeSlotTime).filter(Boolean))];
}

function isDuplicateBookingSlotError(error) {
  return (
    error?.code === 11000 &&
    (error?.keyPattern?.bookingSlotKey || error?.message?.includes("bookingSlotKey"))
  );
}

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
    const filterDoctorId = normalizeText(searchParams.get("doctorId"));
    const reviewsDoctor = normalizeText(searchParams.get("reviewsDoctor"));
    if (reviewsDoctor) {
      await connectDB();
      const doctor = await Doctor.findOne({ name: reviewsDoctor, ...publicDoctorFilter }).select("name rating").lean();
      return NextResponse.json(doctor ? (await publicReviewSummary(doctor)).reviews : []);
    }

    const actor = requestedRole(req);
    if (!actor) return jsonError("A valid appointment scope is required");
    if (filterDoctorId && actor !== "admin") return jsonError("Admin access required", 403);
    if ((slotDoctor || slotDate) && actor !== "patient") return jsonError("Patient access required", 403);
    const session = verifyRoleRequest(req, actor);
    if (!session || (actor === "admin" && !(await verifyAdminRequest(req)))) {
      return jsonError("Authentication required", 401);
    }
    await connectDB();
    if (!(await accountExists(actor, session))) return jsonError("Authentication required", 401);

    if (slotDoctor || slotDate) {
      const clock = currentClinicClock();
      const date = slotDate || clock.date;
      if (!slotDoctor || !isCalendarDate(date) || isPastDate(date, clock)) {
        return jsonError("Invalid slot date");
      }

      const doctor = await Doctor.findOne(mongoose.Types.ObjectId.isValid(slotDoctor)
        ? { _id: slotDoctor }
        : { name: slotDoctor, ...publicDoctorFilter })
        .select("availability availabilityTimings verificationStatus accountStatus").lean();
      if (!doctor) return jsonError("Doctor not found", 404);
      if (!canBookDoctor(doctor)) {
        return jsonError("Doctor is not available for booking", 409);
      }
      const slots = generateTimeSlots(doctor.availabilityTimings);
      if (!slots.length) return jsonError("Doctor's schedule is unavailable for booking", 409);

      return NextResponse.json({
        date,
        clinicDate: clock.date,
        slots,
        elapsedSlots: slots.filter((time) => isElapsedSlot(date, time, clock)),
        bookedSlots: await heldTimes(doctor._id.toString(), date),
      });
    }

    const query = actor === "admin"
      ? { archivedAt: { $exists: false }, ...(requestedEmail && { email: requestedEmail }) }
      : appointmentFilter(actor, session.id);

    const view = searchParams.get("view");
    if (view) {
      if (view === "dashboard" && (actor === "doctor" || actor === "patient")) {
        return NextResponse.json(await dashboardAppointments(query, actor, currentClinicClock().date));
      }
      if (view === "patients" && actor === "doctor") {
        const { items, headers } = await doctorPatientPage(query, readPage(searchParams, ["doctor-patients", session.id]));
        return NextResponse.json(items, { headers });
      }
      return jsonError("Invalid appointment view");
    }
    const tab = searchParams.get("tab");
    if (tab) {
      const status = historyStatus(tab);
      if (actor !== "patient" || !status) return jsonError("Invalid appointment filter");
      query.status = status;
    }
    if (filterDoctorId) {
      if (!mongoose.Types.ObjectId.isValid(filterDoctorId)) return jsonError("Invalid doctor id");
      const doctor = await Doctor.findById(filterDoctorId).select("name email").lean();
      if (!doctor) return jsonError("Doctor not found", 404);
      const id = doctor._id.toString();
      const missingId = { doctorId: { $in: [null, ""] } };
      delete query.archivedAt;
      query.$or = [doctorOwnershipFilter(id)];
      if (doctor.email) query.$or.push({ ...missingId, doctorEmail: doctor.email });
      if (doctor.name) query.$or.push({ ...missingId, doctorEmail: { $in: [null, ""] }, doctor: doctor.name });
    }
    const page = readPage(searchParams, ["appointments", actor, actor === "admin" ? session.email : session.id, tab, filterDoctorId, requestedEmail]);
    const { items, headers } = await appointmentPage(query, actor, page, filterDoctorId);
    if (actor === "doctor") headers["X-Clinic-Date"] = currentClinicClock().date;
    return NextResponse.json(items, { headers });
  } catch (error) {
    if (error instanceof PageInputError) return jsonError(error.message);
    return jsonError("Unable to fetch appointments", 500);
  }
}

export async function POST(req) {
  try {
    const params = new URL(req.url).searchParams;
    if (params.has("scope") && requestedRole(req) !== "patient") {
      return jsonError("Patient access required", 403);
    }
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
    const time = normalizeSlotTime(body.appointmentTime || body.time);
    const symptoms = normalizeText(body.notes || body.symptoms);

    if (!doctorName || !name || !email || !date || !symptoms) {
      return jsonError("All appointment fields are required");
    }

    if (!time) return jsonError("Invalid appointment time");
    if (!isCalendarDate(date)) {
      return jsonError("Use a valid appointment date in YYYY-MM-DD format");
    }
    if (isElapsedSlot(date, time, currentClinicClock())) return jsonError("This appointment slot has elapsed", 400);

    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      return jsonError("Valid doctor id is required");
    }

    await connectDB();

    const user = await User.findById(patient.id).select("email");

    if (!user) {
      return jsonError("Patient account not found", 404);
    }

    if (email !== user.email) {
      return jsonError("Cannot book for another account", 403);
    }

    if (!(await slotsReady())) return jsonError("Appointment booking is temporarily unavailable", 503);
    const appointment = await doctorTransaction(async (session) => {
      const doctor = await lockDoctor({ _id: doctorId }, session);
      if (!doctor) throw new DoctorOperationError(404, "Doctor not found");
      if (!canBookDoctor(doctor)) throw new DoctorOperationError(409, "Doctor is not available for booking");

      const fees = normalizeText(doctor.fees);
      if (!fees) throw new DoctorOperationError(409, "Doctor's consultation fee is unavailable");
      const allowedSlots = generateTimeSlots(doctor.availabilityTimings);
      if (!allowedSlots.length) throw new DoctorOperationError(409, "Doctor's schedule is unavailable for booking");
      if (!allowedSlots.includes(time)) throw new DoctorOperationError(400, "Invalid appointment time slot");

      const doctorIdString = doctor._id.toString();
      if ((await heldTimes(doctorIdString, date, undefined, session)).includes(time)) {
        throw new DoctorOperationError(409, "This appointment slot is already booked");
      }
      if (isElapsedSlot(date, time, currentClinicClock())) throw new DoctorOperationError(400, "This appointment slot has elapsed");

      const [created] = await Appointment.create([{
        patientId: patient.id,
        userId: patient.id,
        doctor: doctor.name,
        doctorId: doctorIdString,
        doctorEmail: doctor.email || "",
        doctorSpecialization: doctor.specialization,
        doctorImage: doctor.image,
        name,
        email,
        date,
        time,
        appointmentDate: date,
        appointmentTime: time,
        bookingSlotKey: buildBookingSlotKey(doctorIdString, date, time),
        fees,
        notes: symptoms,
        symptoms,
        status: "pending",
      }], { session });
      return created;
    });

    return NextResponse.json(
      {
        message: "Appointment booked successfully",
        id: appointment._id.toString(),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DoctorOperationError) return jsonError(error.message, error.status);
    if (isDuplicateBookingSlotError(error)) {
      return jsonError("This appointment slot is already booked", 409);
    }

    return jsonError("Unable to create appointment", 500);
  }
}

export async function PATCH(req) {
  try {
    const actor = requestedRole(req);
    if (!actor) return jsonError("A valid appointment scope is required");
    const session = verifyRoleRequest(req, actor);
    if (!session || (actor === "admin" && !(await verifyAdminRequest(req)))) {
      return jsonError("Authentication required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const id = normalizeText(body.id);
    const status = normalizeText(body.status);
    const expectedStatus = body.expectedStatus === undefined ? undefined : normalizeText(body.expectedStatus);
    const rating = Number(body.rating);
    const review = normalizeText(body.review);

    if (!id) {
      return jsonError("Appointment id is required");
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Invalid appointment id");
    }

    if (status && !appointmentStatuses.has(status)) {
      return jsonError("Invalid appointment status");
    }
    if (expectedStatus !== undefined && !appointmentStatuses.has(expectedStatus)) {
      return jsonError("Invalid expected appointment status");
    }

    await connectDB();
    if (!(await accountExists(actor, session))) return jsonError("Authentication required", 401);
    const filter = { _id: id, ...appointmentFilter(actor, session.id) };
    if (actor === "admin") filter.archivedAt = { $exists: false };

    const currentAppointment = await Appointment.findOne(filter).lean();

    if (!currentAppointment) {
      return jsonError("Appointment not found", 404);
    }

    if (!status && actor === "patient" && rating) {
      if (currentAppointment.status !== "completed") {
        return jsonError("Only completed appointments can be rated", 409);
      }

      const updated = await Appointment.findOneAndUpdate(
        { ...filter, status: "completed" },
        { $set: { rating: Math.min(5, Math.max(1, rating)), review } },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) return jsonError("Appointment changed. Refresh and try again.", 409);

      return NextResponse.json({
        message: "Review saved",
        appointment: pickFields(updated, appointmentFields[actor]),
      });
    }

    if (!status) {
      return jsonError("Appointment status is required");
    }

    const fromStatus = expectedStatus ?? currentAppointment.status;
    if (currentAppointment.status !== fromStatus) {
      return jsonError("Appointment changed. Refresh and try again.", 409);
    }
    if (!canMoveStatus(fromStatus, status, actor)) {
      return jsonError("Invalid appointment status transition", 409);
    }

    const update = { $set: { status } };
    if (isActiveBookingStatus(status)) {
      if (!(await slotsReady())) return jsonError("Appointment booking is temporarily unavailable", 503);
      const slot = canonicalBookingSlot(currentAppointment);
      if (!slot) return jsonError("Appointment slot needs reconciliation", 409);
      if (currentAppointment.bookingSlotKey !== slot.key &&
          (await heldTimes(slot.doctorId, slot.date, id)).includes(slot.time)) {
        return jsonError("This appointment slot is already booked", 409);
      }
      update.$set.bookingSlotKey = slot.key;
    } else {
      update.$unset = { bookingSlotKey: "" };
    }

    const save = (session = null) => Appointment.findOneAndUpdate(
      { ...filter, status: fromStatus }, update, { new: true, runValidators: true, session }
    ).lean();
    const updated = actor === "doctor" ? await doctorTransaction(async (dbSession) => {
      if (!(await lockDoctor({ ...doctorSessionFilter(session), verificationStatus: { $ne: "pending" } }, dbSession))) {
        throw new DoctorOperationError(401, "Authentication required");
      }
      const changed = await save(dbSession);
      if (!changed) throw new DoctorOperationError(409, "Appointment changed. Refresh and try again.");
      return changed;
    }) : await save();
    if (!updated) return jsonError("Appointment changed. Refresh and try again.", 409);

    return NextResponse.json({
      message: "Appointment updated",
      appointment: pickFields(updated, appointmentFields[actor]),
    });
  } catch (error) {
    if (error instanceof DoctorOperationError) return jsonError(error.message, error.status);
    if (isDuplicateBookingSlotError(error)) {
      return jsonError("This appointment slot is already booked", 409);
    }

    return jsonError("Unable to update appointment", 500);
  }
}

export async function DELETE(req) {
  try {
    const params = new URL(req.url).searchParams;
    if (params.has("scope") && requestedRole(req) !== "admin") {
      return jsonError("Admin access required", 403);
    }
    if (!(await verifyAdminRequest(req))) {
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
    const filter = { _id: id, archivedAt: { $exists: false } };
    const current = await Appointment.findOne(filter).select("status").lean();
    if (!current) return jsonError("Appointment not found", 404);

    const fields = { archivedAt: new Date() };
    if (isActiveBookingStatus(current.status)) fields.status = "cancelled";
    const result = await Appointment.updateOne(
      { ...filter, status: current.status },
      { $set: fields, $unset: { bookingSlotKey: "" } },
      { runValidators: true }
    );
    if (!result.modifiedCount) return jsonError("Appointment changed. Refresh and try again.", 409);

    return NextResponse.json({ message: "Appointment archived" });
  } catch {
    return jsonError("Unable to delete appointment", 500);
  }
}
