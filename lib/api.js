import { NextResponse } from "next/server";
import { readJsonObject } from "./request-body.js";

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

export function jsonError(error, status = 400) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export const readJson = readJsonObject;
