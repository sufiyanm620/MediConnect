import { NextResponse } from "next/server";
import { doctorResponse } from "@/lib/response-fields";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { generateTimeSlots } from "@/lib/appointment-slots";
import { getAdminRequestSession, verifyAdminRequest } from "@/lib/admin-auth";
import { availabilityOptions, changeDoctorState, DoctorOperationError } from "@/lib/doctor-lifecycle";
import { listDoctors, directorySpecialties } from "@/services/doctor-directory";
import { PageInputError } from "@/lib/pagination";
import Doctor from "@/models/Doctor";
import { doctorProfileUpdates } from "@/lib/doctor-profile";
import { credentialRules, InputError, newPassword, numericRange, textLimit, validatedFields } from "@/lib/validation";
import {
  jsonError,
  isValidEmail,
  normalizeEmail,
  normalizeNumber,
  normalizeText,
  readJson,


} from "@/lib/api";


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

export async function GET(req) {
  try {
    await connectDB();

    const params = new URL(req.url).searchParams;
    const { items, headers } = await listDoctors(params);
    if (params.get("facets") === "1") return NextResponse.json({ items, specialties: await directorySpecialties() }, { headers });
    return NextResponse.json(items, { headers });
  } catch (error) {
    if (error instanceof PageInputError) return jsonError(error.message);
    return jsonError("Unable to fetch doctors", 500);
  }
}

export async function POST(req) {
  try {
    if (!(await verifyAdminRequest(req))) {
      return jsonError("Admin access required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const input = { ...doctorProfileUpdates(body, true), ...validatedFields(body, {
      ...credentialRules, slug: textLimit(120), rating: numericRange(0, 5),
      addressLine1: textLimit(200), addressLine2: textLimit(200),
    }) };
    const doctor = normalizeDoctorInput(input);
    if (!availabilityOptions.has(doctor.availability)) return jsonError("Invalid availability");
    if (!generateTimeSlots(body.availabilityTimings).length) return jsonError("Invalid availability timings");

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
    newPassword(doctor.password, "password");

    await connectDB();

    const createdDoctor = await Doctor.create({
      ...doctor,
      role: "doctor",
      verificationStatus: "pending",
      password: await bcrypt.hash(doctor.password, 10),
    });

    return NextResponse.json(
      {
        message: "Doctor added successfully",
        doctor: doctorResponse(createdDoctor, "admin"),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    if (error?.code === 11000) {
      return jsonError("Doctor already exists", 409);
    }

    return jsonError("Unable to add doctor", 500);
  }
}

export async function PATCH(req) {
  try {
    const actor = await getAdminRequestSession(req);
    if (!actor) {
      return jsonError("Admin access required", 401);
    }

    const body = await readJson(req);

    if (!body) {
      return jsonError("Invalid request body");
    }

    const { id, availability } = validatedFields(body, { id: textLimit(24), availability: textLimit(20) });

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Valid doctor id is required");
    }

    if (!availabilityOptions.has(availability)) return jsonError("Invalid availability");
    const doctor = await changeDoctorState({ id, action: "availability", actor,
      updates: { availability }, reason: "Admin updated appointment availability" });

    return NextResponse.json({ message: "Doctor updated", doctor: doctorResponse(doctor, "admin") });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    if (error instanceof DoctorOperationError) return jsonError(error.message, error.status);
    return jsonError("Unable to update doctor", 500);
  }
}
