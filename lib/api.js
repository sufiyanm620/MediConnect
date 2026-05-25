import { NextResponse } from "next/server";

export const appointmentStatuses = new Set([
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "completed",
]);

export function normalizeEmail(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function cleanObject(input, allowedKeys) {
  return allowedKeys.reduce((result, key) => {
    const value = input[key];

    if (typeof value === "string") {
      result[key] = value.trim();
    } else if (value !== undefined) {
      result[key] = value;
    }

    return result;
  }, {});
}

export function jsonError(error, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export function serializeMongoDocument(document) {
  if (!document) return null;

  return {
    ...document,
    _id: document._id?.toString(),
  };
}

export function serializeMongoDocuments(documents) {
  return documents.map(serializeMongoDocument);
}
