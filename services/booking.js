import Appointment from "@/models/Appointment";
import { activeBookingStatuses, buildBookingSlotKey } from "@/lib/booking-slot";
import { clinicClock, generateTimeSlots, isElapsedSlot, normalizeSlotTime } from "@/lib/appointment-slots";
import { canBookDoctor } from "@/lib/doctor-state";
import { doctorTransaction, DoctorOperationError, lockDoctor } from "@/lib/doctor-lifecycle";
import { normalizeText } from "@/lib/api";
import { operationEvent } from "@/lib/operations";

export function isActiveBookingStatus(status) {
  return activeBookingStatuses.includes(status);
}

export function currentClinicClock() {
  return clinicClock(new Date(), process.env.CLINIC_TIMEZONE || undefined);
}

export async function heldTimes(doctorId, date, exceptId, session = null) {
  const rows = await Appointment.find({
    doctorId,
    status: { $in: activeBookingStatuses },
    $or: [{ appointmentDate: date }, { date }],
    ...(exceptId && { _id: { $ne: exceptId } }),
  }).session(session).select("appointmentTime time").lean();
  return [...new Set(rows.flatMap((row) => [row.appointmentTime, row.time])
    .map(normalizeSlotTime).filter(Boolean))];
}

export function isDuplicateBookingSlotError(error) {
  return (
    error?.code === 11000 &&
    (error?.keyPattern?.bookingSlotKey || error?.message?.includes("bookingSlotKey"))
  );
}

export function reserveAppointment({ doctorId, patientId, name, email, date, time, symptoms }) {
  return doctorTransaction(async (session) => {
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
      operationEvent("booking_conflict");
      throw new DoctorOperationError(409, "This appointment slot is already booked");
    }
    if (isElapsedSlot(date, time, currentClinicClock())) throw new DoctorOperationError(400, "This appointment slot has elapsed");

    const [created] = await Appointment.create([{
      patientId: patientId,
      userId: patientId,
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
}
