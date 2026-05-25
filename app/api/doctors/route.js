import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { doctors as defaultDoctors } from "@/lib/doctors";
import { connectDB } from "@/lib/mongodb";
import { verifyAdminRequest } from "@/lib/admin-auth";
import Doctor from "@/models/Doctor";
import {
  jsonError,
  isValidEmail,
  normalizeEmail,
  normalizeNumber,
  normalizeText,
  readJson,
  serializeMongoDocument,
  serializeMongoDocuments,
} from "@/lib/api";

function withoutPassword(document) {
  if (!document) return null;

  const safeDocument = document.toObject ? document.toObject() : { ...document };
  delete safeDocument.password;
  return safeDocument;
}

function makeSlug(name) {
  return normalizeText(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeDoctorInput(body) {
  const name = normalizeText(body.name);
  const address = Array.isArray(body.address)
    ? body.address.map(normalizeText).filter(Boolean)
    : [normalizeText(body.addressLine1), normalizeText(body.addressLine2)].filter(Boolean);

  return {
    slug: makeSlug(body.slug || name),
    name,
    email: normalizeEmail(body.email),
    password: normalizeText(body.password),
    specialization: normalizeText(body.specialization),
    degree: normalizeText(body.degree) || "MBBS",
    experience: normalizeNumber(body.experience, 1),
    location: normalizeText(body.location),
    availability: normalizeText(body.availability) || "Available",
    fees: normalizeText(body.fees),
    rating: normalizeNumber(body.rating, 4.8),
    patients: normalizeText(body.patients) || "New doctor",
    focus: normalizeText(body.focus),
    image: normalizeText(body.image) || "/doctor.png",
    availabilityTimings: normalizeText(body.availabilityTimings) || "09:00 AM - 05:00 PM",
    address,
  };
}

async function seedDoctorsIfEmpty() {
  const existingCount = await Doctor.estimatedDocumentCount();

  if (existingCount > 0) {
    return;
  }

  await Doctor.insertMany(
    defaultDoctors.map((doctor) => ({
      ...doctor,
      source: "seed",
    }))
  );
}

export async function GET() {
  try {
    await connectDB();
    await seedDoctorsIfEmpty();

    const doctors = await Doctor.find({}).sort({ createdAt: 1, name: 1 });

    return NextResponse.json(serializeMongoDocuments(doctors.map(withoutPassword)));
  } catch {
    return jsonError("Unable to fetch doctors", 500);
  }
}

export async function POST(req) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const doctor = normalizeDoctorInput(body);

    if (
      !doctor.name ||
      !doctor.email ||
      !doctor.password ||
      !doctor.specialization ||
      !doctor.fees ||
      doctor.address.length === 0
    ) {
      return jsonError("Name, email, password, specialization, fees, and address are required");
    }

    if (!isValidEmail(doctor.email)) {
      return jsonError("Valid email is required");
    }

    if (doctor.password.length < 6) {
      return jsonError("Password must be at least 6 characters");
    }

    await connectDB();
    await seedDoctorsIfEmpty();

    const createdDoctor = await Doctor.create({
      ...doctor,
      password: await bcrypt.hash(doctor.password, 10),
    });

    return NextResponse.json(
      {
        message: "Doctor added successfully",
        doctor: serializeMongoDocument(withoutPassword(createdDoctor)),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError("Doctor already exists", 409);
    }

    return jsonError("Unable to add doctor", 500);
  }
}

export async function PATCH(req) {
  try {
    if (!verifyAdminRequest(req)) {
      return jsonError("Admin access required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const id = normalizeText(body.id);
    const availability = normalizeText(body.availability);

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Valid doctor id is required");
    }

    if (!availability) {
      return jsonError("Availability is required");
    }

    await connectDB();
    const doctor = await Doctor.findByIdAndUpdate(id, { availability }, { new: true });

    if (!doctor) {
      return jsonError("Doctor not found", 404);
    }

    return NextResponse.json({ message: "Doctor updated" });
  } catch {
    return jsonError("Unable to update doctor", 500);
  }
}
