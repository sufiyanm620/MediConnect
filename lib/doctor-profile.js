import { cleanObject } from "./api.js";

const profileFields = ["name", "specialization", "degree", "experience", "location", "fees", "about", "focus", "image",
  "availability", "availabilityTimings", "address"];

export function doctorProfileUpdates(body, admin = false) {
  return cleanObject(body, admin ? [...profileFields, "patients"] : profileFields);
}
