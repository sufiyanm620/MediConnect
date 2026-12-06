import mongoose from "mongoose";

const DoctorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, unique: true, sparse: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    role: { type: String, default: "doctor" },
    specialization: { type: String, required: true },
    degree: { type: String, default: "MBBS" },
    experience: { type: Number, default: 1 },
    location: String,
    fees: { type: String, required: true },
    about: String,
    focus: String,
    image: String,
    availability: { type: String, default: "Available" },
    availabilityTimings: String,
    verificationStatus: { type: String, enum: ["pending", "verified"] },
    accountStatus: { type: String, enum: ["active", "suspended", "archived"] },
    sessionVersion: Number,
    bookingFence: Number,
    rating: { type: Number, default: 4.8 },
    patients: String,
    address: [String],
    source: String,
  },
  { collection: "doctors", timestamps: true }
);

DoctorSchema.index({ availability: 1 });
DoctorSchema.index({ createdAt: -1, _id: -1 });
DoctorSchema.index({ specialization: 1, createdAt: -1, _id: -1 });

export default mongoose.models.Doctor || mongoose.model("Doctor", DoctorSchema);
