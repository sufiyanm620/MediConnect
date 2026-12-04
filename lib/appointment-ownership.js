const immutableId = /^[0-9a-f]{24}$/i;

function isAbsent(field) {
  return { $in: [{ $ifNull: [field, ""] }, [""]] };
}

export function patientOwnershipFilter(id) {
  return {
    $or: [
      {
        patientId: id,
        $expr: {
          $and: [
            { $eq: ["$patientId", id] },
            { $or: [isAbsent("$userId"), { $eq: ["$userId", id] }] },
          ],
        },
      },
      { userId: id, $expr: { $and: [isAbsent("$patientId"), { $eq: ["$userId", id] }] } },
    ],
  };
}

export function doctorOwnershipFilter(id) {
  return { doctorId: id, $expr: { $eq: ["$doctorId", id] } };
}

export function ownershipIssues({ patientId, userId, doctorId }) {
  const issues = [];
  const absent = (id) => id === undefined || id === null || id === "";
  const valid = (id) => typeof id === "string" && immutableId.test(id) && id === id.toLowerCase();
  if (!valid(absent(patientId) ? userId : patientId)) issues.push("missingOrInvalidPatientId");
  if (!absent(patientId) && !absent(userId) && patientId !== userId) issues.push("conflictingPatientIds");
  if (!valid(doctorId)) issues.push("missingOrInvalidDoctorId");
  return issues;
}
