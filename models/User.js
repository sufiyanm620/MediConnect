import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    phone: String,
    gender: String,
    bloodGroup: String,
    dob: String,
    address: String,
    medicalHistory: String,
    image: String,
  },
  { timestamps: true }
);

UserSchema.index({ createdAt: -1, _id: -1 });

export default mongoose.models.User || mongoose.model("User", UserSchema);
