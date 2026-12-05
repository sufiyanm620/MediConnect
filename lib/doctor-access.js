import { connectDB } from "@/lib/mongodb";
import Doctor from "@/models/Doctor";
import { activeDoctorFilter } from "@/lib/doctor-state";

export function doctorSessionFilter(session) {
  const version = session.sessionVersion === undefined ? 0 : session.sessionVersion;
  if (!Number.isSafeInteger(version) || version < 0) return { _id: null };
  const allowedVersion = version === 0
    ? { $or: [{ sessionVersion: { $exists: false } }, { sessionVersion: 0 }] }
    : { sessionVersion: version };
  return { _id: session.id, $and: [activeDoctorFilter, allowedVersion] };
}

export async function getDoctorSessionState(session) {
  await connectDB();
  return Doctor.findOne(doctorSessionFilter(session)).select("verificationStatus").lean();
}
