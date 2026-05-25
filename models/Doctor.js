import mongoose from "mongoose";

const DoctorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, unique: true, sparse: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    password: String,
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
    rating: { type: Number, default: 4.8 },
    patients: String,
    address: [String],
    source: String,
  },
  { timestamps: true }
);

DoctorSchema.index({ email: 1 });
DoctorSchema.index({ slug: 1 });
DoctorSchema.index({ availability: 1 });

export default mongoose.models.Doctor || mongoose.model("Doctor", DoctorSchema);
