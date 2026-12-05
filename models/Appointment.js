import mongoose from "mongoose";
import { slotKeyIndex } from "../lib/booking-slot.js";

const AppointmentSchema = new mongoose.Schema(
  {
    patientId: { type: String, required: true },
    userId: { type: String, required: true },
    doctor: { type: String, required: true },
    doctorId: { type: String, required: true },
    doctorEmail: String,
    doctorSpecialization: String,
    doctorImage: String,
    name: { type: String, required: true },
    email: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    appointmentDate: String,
    appointmentTime: String,
    bookingSlotKey: String,
    archivedAt: Date,
    fees: String,
    notes: String,
    rating: Number,
    review: String,
    symptoms: String,
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled", "completed"],
      default: "pending",
    },
    paymentStatus: { type: String, default: "unpaid" },
  },
  { timestamps: true }
);

AppointmentSchema.index({ patientId: 1, createdAt: -1 });
AppointmentSchema.index({ doctorId: 1, createdAt: -1 });
AppointmentSchema.index({ doctorId: 1, appointmentDate: 1, appointmentTime: 1, status: 1 });
AppointmentSchema.index(
  { bookingSlotKey: 1 },
  slotKeyIndex
);
AppointmentSchema.index({ email: 1, createdAt: -1 });
AppointmentSchema.index({ status: 1, createdAt: -1 });
AppointmentSchema.index({ createdAt: -1, _id: -1 });
AppointmentSchema.index({ doctorId: 1, createdAt: -1, _id: -1 });
AppointmentSchema.index({ patientId: 1, createdAt: -1, _id: -1 });
AppointmentSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export default mongoose.models.Appointment ||
  mongoose.model("Appointment", AppointmentSchema);
