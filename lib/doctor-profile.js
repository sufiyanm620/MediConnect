import { accountName, imageText, InputError, numericRange, textLimit, validatedFields } from "./validation.js";
import { generateTimeSlots } from "./appointment-slots.js";

const profileRules = {
  name: accountName, specialization: textLimit(100, { min: 1 }), degree: textLimit(120),
  experience: numericRange(0, 100), location: textLimit(160), fees: textLimit(80),
  about: textLimit(3000), focus: textLimit(3000), image: imageText,
  availability: textLimit(20, { values: ["Available", "Unavailable", "Blocked"] }),
  availabilityTimings: textLimit(120, { check: (value) => generateTimeSlots(value).length > 0 }),
  address: (value) => {
    if (!Array.isArray(value) || value.length > 6) throw new InputError("Invalid address");
    return value.map((line) => textLimit(200)(line, "address")).filter(Boolean);
  },
};

export function doctorProfileUpdates(body, admin = false) {
  return validatedFields(body, admin ? { ...profileRules, patients: textLimit(80) } : profileRules);
}
