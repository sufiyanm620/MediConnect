import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { limitAuth } from "@/lib/auth-store";
import { setAuthCookie } from "@/lib/auth";
import { createAccountToken, sessionStoreError } from "@/lib/account-sessions";
import { isValidEmail, jsonError, normalizeEmail, normalizeText, readJson } from "@/lib/api";
import { connectDB } from "@/lib/mongodb";
import { accountFields, pickFields } from "@/lib/response-fields";
import User from "@/models/User";
import { accountName, credentialRules, InputError, newPassword, validatedFields } from "@/lib/validation";
import { operationEvent } from "@/lib/operations";

export async function registerPatient(req, message) {
  try {
    const body = await readJson(req);
    if (!body) return jsonError("Invalid request body");
    const input = validatedFields(body, { ...credentialRules, name: accountName });
    const name = normalizeText(input.name);
    const email = normalizeEmail(input.email);
    const limited = await limitAuth("signup", "patient", email);
    if (limited) return limited;
    const password = normalizeText(input.password);
    if (!name || !email || !password) return jsonError("All fields are required");
    if (!isValidEmail(email)) return jsonError("Valid email is required");
    if (password.length < 6) return jsonError("Password must be at least 6 characters");
    newPassword(password, "password");

    await connectDB();
    if (await User.exists({ email })) return jsonError("User already exists", 409);
    await User.create({ name, email, password: await bcrypt.hash(password, 10) });
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    if (error?.code === 11000) return jsonError("User already exists", 409);
    return jsonError("Signup failed", 500);
  }
}

export async function loginPatient(req, legacy = false) {
  try {
    const body = await readJson(req);
    if (!body) return jsonError("Invalid request body");
    const input = validatedFields(body, credentialRules);
    const email = normalizeEmail(input.email);
    const limited = await limitAuth("login", "patient", email);
    if (limited) return limited;
    const password = normalizeText(input.password);
    if (!email || !password) return jsonError("Email and password are required");
    if (!isValidEmail(email)) return jsonError("Valid email is required");

    await connectDB();
    const user = await User.findOne({ email }).select("+password");
    if (!user?.password || !(await bcrypt.compare(password, user.password))) {
      return jsonError("Invalid email or password", 401);
    }
    const response = NextResponse.json({ message: "Login successful", user: pickFields(user, accountFields),
      ...(legacy && { email: user.email, name: user.name }) });
    setAuthCookie(response, "patientToken", await createAccountToken("patient", user));
    return response;
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message);
    operationEvent("auth_operation_failed", { role: "patient", action: "login" });
    return sessionStoreError(error) || jsonError("Unable to sign in", 500);
  }
}
