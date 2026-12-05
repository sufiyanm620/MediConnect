import { NextResponse } from "next/server";
import { accountFields, pickFields } from "@/lib/response-fields";
import { limitAuth } from "@/lib/auth-store";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { generateTimeSlots } from "@/lib/appointment-slots";
import Doctor from "@/models/Doctor";
import { setAuthCookie } from "@/lib/auth";
import { createAccountToken, sessionStoreError } from "@/lib/account-sessions";
import { doctorProfileUpdates } from "@/lib/doctor-profile";
import { credentialRules, InputError, newPassword, validatedFields } from "@/lib/validation";
import { operationEvent } from "@/lib/operations";
import {
  isValidEmail,
  jsonError,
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

async function makeUniqueSlug(name) {
  const baseSlug = makeSlug(name) || `doctor-${Date.now()}`;
  let slug = baseSlug;
  let suffix = 1;

  while (await Doctor.exists({ slug })) {
    suffix += 1;
    slug = `${baseSlug}-${suffix}`;
  }

  return slug;
}


export async function POST(req) {
  try {
    const raw = await readJson(req);

    if (!raw) {
      return jsonError("Invalid request body");
    }
    const body = { ...doctorProfileUpdates(raw), ...validatedFields(raw, credentialRules) };

    const name = normalizeText(body.name);
    const email = normalizeEmail(body.email);
    const limited = await limitAuth("signup", "doctor", email);
    if (limited) return limited;
    const password = typeof body.password === "string" ? body.password : "";
    const specialization = normalizeText(body.specialization);
    if (!generateTimeSlots(body.availabilityTimings).length) return jsonError("Invalid availability timings");
    const fees = normalizeText(body.fees) || "$50";

    if (!name || !email || !password || !specialization) {
      return jsonError("Name, email, password, and specialization are required");
    }

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required");
    }

    if (password.length < 6) {
      return jsonError("Password must be at least 6 characters");
    }
    newPassword(password, "password");

    await connectDB();

    const doctor = await Doctor.create({
      name,
      slug: await makeUniqueSlug(name),
      email,
      password: await bcrypt.hash(password, 10),
      role: "doctor",
      verificationStatus: "pending",
      specialization,
      degree: normalizeText(body.degree) || "MBBS",
      experience: normalizeNumber(body.experience, 1),
      fees,
      location: normalizeText(body.location),
      focus: normalizeText(body.focus),
      image: normalizeText(body.image) || "/doctor.png",
      availability: "Available",
      availabilityTimings: normalizeText(body.availabilityTimings) || "09:00 AM - 05:00 PM",
      address: Array.isArray(body.address) ? body.address.map(normalizeText).filter(Boolean) : [],
      source: "doctor-signup",
    });

    const token = await createAccountToken("doctor", doctor);
    const response = NextResponse.json(
      {
        message: "Doctor account created",

        doctor: pickFields(doctor, accountFields),
      },
      { status: 201 }
    );

    setAuthCookie(response, "doctorToken", token);

    return response;
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    if (error?.code === 11000) {
      return jsonError("Doctor already exists", 409);
    }

    operationEvent("auth_operation_failed", { role: "doctor", action: "signup" });
    if (sessionStoreError(error)) return jsonError("Account created. Please sign in when authentication is available.", 503);
    return jsonError("Unable to create account", 500);
  }
}
