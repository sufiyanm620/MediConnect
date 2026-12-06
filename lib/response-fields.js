import { canBookDoctor, doctorState } from "./doctor-state.js";

export const publicDoctorFields = [
  "_id", "slug", "name", "specialization", "degree", "experience", "location",
  "fees", "about", "focus", "image", "availability", "availabilityTimings", "rating", "source",
];
export const ownDoctorFields = [...publicDoctorFields, "email", "address"];
export const doctorStateFields = ["verificationStatus", "accountStatus"];

export function doctorResponse(doctor, scope = "public") {
  const state = doctorState(doctor);
  const fields = scope === "own" ? ownDoctorFields : publicDoctorFields;
  return {
    ...pickFields(doctor, fields),
    availability: state.availability,
    verification: state.verification,
    canBook: canBookDoctor(doctor),
    ...(scope === "admin" && { account: state.account }),
  };
}
export const accountFields = ["_id", "name", "email"];
export const patientProfileFields = [
  ...accountFields, "phone", "gender", "bloodGroup", "dob", "address", "medicalHistory", "image",
];
export const adminAppointmentFields = ["_id", "name", "doctor", "doctorImage", "date", "time", "status"];
const appointmentBase = ["_id", "date", "time", "appointmentDate", "appointmentTime", "status"];
export const appointmentFields = {
  patient: [...appointmentBase, "doctor", "doctorImage", "doctorSpecialization", "symptoms", "rating", "review"],
  doctor: [...appointmentBase, "name", "email", "fees", "paymentStatus"],
  admin: adminAppointmentFields,
};

export function pickFields(record, fields) {
  return Object.fromEntries(fields.flatMap((key) => {
    const value = record[key];
    if (value === undefined) return [];
    return [[key, key === "_id" ? value.toString() : value]];
  }));
}
