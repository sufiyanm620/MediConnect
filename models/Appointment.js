import mongoose from "mongoose";

const AppointmentSchema = new mongoose.Schema(
  {
    patientId: String,
    userId: String,
    doctor: { type: String, required: true },
    doctorId: String,
    doctorEmail: String,
    name: { type: String, required: true },
    email: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    appointmentDate: String,
    appointmentTime: String,
    fees: String,
    notes: String,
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
AppointmentSchema.index({ email: 1, createdAt: -1 });
AppointmentSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.Appointment ||
  mongoose.model("Appointment", AppointmentSchema);
