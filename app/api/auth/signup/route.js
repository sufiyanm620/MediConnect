import { registerPatient } from "@/services/patient-auth";

export async function POST(req) {
  return registerPatient(req, "User created successfully");
}
