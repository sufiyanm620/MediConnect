export const activeDoctorFilter = {
  $or: [{ accountStatus: { $exists: false } }, { accountStatus: "active" }],
};

export const publicDoctorFilter = {
  $and: [activeDoctorFilter, { $or: [{ verificationStatus: { $exists: false } }, { verificationStatus: "verified" }] }],
};

export function doctorState(doctor) {
  return {
    verification: doctor.verificationStatus === undefined ? "unrecorded" : doctor.verificationStatus,
    account: doctor.accountStatus === undefined ? "active" : doctor.accountStatus,
    availability: doctor.availability || "Available",
  };
}

export function canBookDoctor(doctor) {
  const { verification, account, availability } = doctorState(doctor);
  return account === "active" && (verification === "unrecorded" || verification === "verified") &&
    availability === "Available";
}

export function verificationLabel(verification) {
  if (verification === "verified") return "Listing approved by clinic admin";
  if (verification === "pending") return "Listing approval pending";
  return "Verification not recorded";
}
