import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import { doctors as defaultDoctors } from "@/lib/doctors";
import { verifyAdminRequest } from "@/lib/admin-auth";
import {
  jsonError,
  normalizeEmail,
  normalizeNumber,
  normalizeText,
  readJson,
  serializeMongoDocument,
  serializeMongoDocuments,
} from "@/lib/api";

function doctorsCollection(db) {
  return db.collection("doctors");
}

function withoutPassword(document) {
  if (!document) return null;

  const safeDocument = { ...document };
  delete safeDocument.password;
  return safeDocument;
}

function withoutPasswords(documents) {
  return documents.map(withoutPassword);
}

function makeSlug(name) {
  return normalizeText(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeDoctorInput(body) {
  const name = normalizeText(body.name);
  const slug = makeSlug(body.slug || name);
  const email = normalizeEmail(body.email);
  const password = normalizeText(body.password);
  const address = Array.isArray(body.address)
    ? body.address.map(normalizeText).filter(Boolean)
    : [normalizeText(body.addressLine1), normalizeText(body.addressLine2)].filter(Boolean);

  return {
    slug,
    name,
    email,
    password,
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
    address,
  };
}

async function seedDoctorsIfEmpty(collection) {
  const existingCount = await collection.estimatedDocumentCount();

  if (existingCount > 0) {
    return;
  }

  await collection.createIndex({ slug: 1 }, { unique: true });
  await collection.insertMany(
    defaultDoctors.map((doctor) => ({
      ...doctor,
      createdAt: new Date(),
      source: "seed",
    }))
  );
}

export async function GET() {
  const { connectDB } = await import("@/lib/mongodb");
  const db = await connectDB();
  const collection = doctorsCollection(db);

  await seedDoctorsIfEmpty(collection);

  const doctors = await collection.find({}).sort({ createdAt: 1, name: 1 }).toArray();

  return NextResponse.json(serializeMongoDocuments(withoutPasswords(doctors)));
}

export async function POST(req) {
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

  if (doctor.password.length < 6) {
    return jsonError("Password must be at least 6 characters");
  }

  const { connectDB } = await import("@/lib/mongodb");
  const db = await connectDB();
  const collection = doctorsCollection(db);

  await seedDoctorsIfEmpty(collection);

  try {
    await collection.createIndex({ slug: 1 }, { unique: true });
    await collection.createIndex({ email: 1 }, { unique: true, sparse: true });
    const hashedPassword = await bcrypt.hash(doctor.password, 10);
    const result = await collection.insertOne({
      ...doctor,
      password: hashedPassword,
      createdAt: new Date(),
    });

    const safeDoctor = { ...doctor };
    delete safeDoctor.password;

    return NextResponse.json({
      message: "Doctor added successfully",
      doctor: serializeMongoDocument({ ...safeDoctor, _id: result.insertedId }),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError("Doctor already exists", 409);
    }

    return jsonError("Unable to add doctor", 500);
  }
}

export async function PATCH(req) {
  if (!verifyAdminRequest(req)) {
    return jsonError("Admin access required", 401);
  }

  const body = await readJson(req);

  if (!body) {
    return jsonError("Invalid request body");
  }

  const id = normalizeText(body.id);
  const availability = normalizeText(body.availability);

  if (!id || !ObjectId.isValid(id)) {
    return jsonError("Valid doctor id is required");
  }

  if (!availability) {
    return jsonError("Availability is required");
  }

  const { connectDB } = await import("@/lib/mongodb");
  const db = await connectDB();
  const result = await doctorsCollection(db).updateOne(
    { _id: new ObjectId(id) },
    { $set: { availability, updatedAt: new Date() } }
  );

  if (result.matchedCount === 0) {
    return jsonError("Doctor not found", 404);
  }

  return NextResponse.json({ message: "Doctor updated" });
}
