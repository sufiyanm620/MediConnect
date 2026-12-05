import { getAccountRequestSession, sessionStoreError } from "@/lib/account-sessions";
import { getDoctorSessionState } from "@/lib/doctor-access";
import { limitAuth } from "@/lib/auth-store";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { jsonError } from "@/lib/api";
import { BodyTooLarge, readBoundedBody } from "@/lib/request-body";
import { profileImageLimit, profileImageTypes } from "@/lib/profile-image";
import { InvalidProfileImage, sanitizeProfileImage, sendCloudinaryImage } from "@/services/profile-image-upload";
import { operationEvent } from "@/lib/operations";

export const runtime = "nodejs";

export async function POST(req) {
  const roles = new URL(req.url).searchParams.getAll("role");
  const [role] = roles;
  if (roles.length !== 1 || (role !== "patient" && role !== "doctor")) return jsonError("Invalid image upload role");
  try {
    const session = await getAccountRequestSession(req, role);
    if (!session) return jsonError("Authentication required", 401);
    await connectDB();
    if (!(await (role === "doctor" ? getDoctorSessionState(session) : User.exists({ _id: session.id })))) {
      return jsonError("Authentication required", 401);
    }
    const type = req.headers.get("content-type");
    if (!profileImageTypes.includes(type)) return jsonError("Choose a JPEG, PNG, or WebP image.", 415);
    const limited = await limitAuth("upload", role, session.id);
    if (limited) return limited;
    const image = await sanitizeProfileImage(await readBoundedBody(req, profileImageLimit), type);
    const url = await sendCloudinaryImage(image, {
      cloud: process.env.CLOUDINARY_CLOUD_NAME, apiKey: process.env.CLOUDINARY_API_KEY, secret: process.env.CLOUDINARY_API_SECRET,
    });
    return Response.json({ url }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const unavailable = sessionStoreError(error);
    if (unavailable) return unavailable;
    if (error instanceof BodyTooLarge) return jsonError("The image must be 3 MiB or smaller.", 413);
    if (error instanceof InvalidProfileImage) return jsonError(error.message);
    operationEvent("profile_upload_unavailable", { role });
    return jsonError("Photo upload is unavailable. Please try again later.", 503);
  }
}
