import { loginPatient } from "@/services/patient-auth";

export async function POST(req) {
  return loginPatient(req);
}
