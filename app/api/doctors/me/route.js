import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { connectDB } from "@/lib/mongodb";
import { verifyRoleRequest } from "@/lib/auth";
import { jsonError, serializeMongoDocument } from "@/lib/api";

function withoutPassword(document) {
  if (!document) return null;

  const safeDocument = { ...document };
  delete safeDocument.password;
  return safeDocument;
}

export async function GET(req) {
  const doctorPayload = verifyRoleRequest(req, "doctor", "doctorToken");

  if (!doctorPayload) {
    return jsonError("Doctor access required", 401);
  }

  const db = await connectDB();
  const query = ObjectId.isValid(doctorPayload.id)
    ? { _id: new ObjectId(doctorPayload.id) }
    : { email: doctorPayload.email };
  const doctor = await db.collection("doctors").findOne(query);

  if (!doctor) {
    return jsonError("Doctor not found", 404);
  }

  return NextResponse.json(serializeMongoDocument(withoutPassword(doctor)));
}
