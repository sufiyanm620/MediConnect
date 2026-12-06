import { isCalendarDate } from "./appointment-slots.js";
import { isNewProfileImage } from "./profile-image.js";

export class InputError extends Error {}

export function textLimit(max, { min = 0, trim = true, values, check } = {}) {
  return (value, key) => {
    if (typeof value !== "string") throw new InputError(`Invalid ${key}`);
    const result = trim ? value.trim() : value;
    if (result.length < min || result.length > max || (values && !values.includes(result)) ||
        (check && !check(result))) throw new InputError(`Invalid ${key}`);
    return result;
  };
}

export function numericRange(min, max, integer = false) {
  return (value, key) => {
    const result = typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : value;
    if (!Number.isFinite(result) || result < min || result > max || (integer && !Number.isInteger(result))) {
      throw new InputError(`Invalid ${key}`);
    }
    return result;
  };
}

export function validatedFields(body, rules) {
  return Object.fromEntries(Object.entries(rules).flatMap(([key, validate]) =>
    Object.hasOwn(body, key) ? [[key, validate(body[key], key)]] : []));
}

export const credentialRules = { email: textLimit(254), password: textLimit(1024, { trim: false }) };
export const accountName = textLimit(120, { min: 1 });
export const newPassword = textLimit(72, { trim: false, min: 6, check: (value) => Buffer.byteLength(value) <= 72 });
export const imageText = textLimit(2048, { check: isNewProfileImage });

export const patientProfileRules = {
  name: accountName,
  phone: textLimit(32),
  gender: textLimit(16, { values: ["", "Female", "Male", "Other"] }),
  bloodGroup: textLimit(3, { values: ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] }),
  dob: textLimit(10, { check: (value) => !value || isCalendarDate(value) && value <= new Date().toISOString().slice(0, 10) }),
  address: textLimit(500), medicalHistory: textLimit(4000), image: imageText,
};

export const bookingRules = {
  doctor: textLimit(120), doctorId: textLimit(24), name: textLimit(120), email: textLimit(254),
  appointmentDate: textLimit(10), date: textLimit(10), appointmentTime: textLimit(15), time: textLimit(15),
  notes: textLimit(2000), symptoms: textLimit(2000),
};

export const appointmentUpdateRules = {
  id: textLimit(24), status: textLimit(20), expectedStatus: textLimit(20),
  rating: numericRange(1, 5, true), review: textLimit(1500),
};
