import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { cloudinaryDelivery, profileImageLimit, profileImageTypes } from "../lib/profile-image.js";

export class InvalidProfileImage extends Error {}

export async function sanitizeProfileImage(buffer, contentType) {
  if (!profileImageTypes.includes(contentType) || !buffer.length || buffer.length > profileImageLimit) {
    throw new InvalidProfileImage("Choose a JPEG, PNG, or WebP image up to 3 MiB.");
  }
  try {
    const image = sharp(buffer, { limitInputPixels: 12_000_000, failOn: "error" });
    const metadata = await image.metadata();
    if (`image/${metadata.format}` !== contentType || (metadata.pages || 1) !== 1 ||
        metadata.width * metadata.height > 12_000_000) throw new Error();
    return await image.rotate().resize({ width: 960, height: 960, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
  } catch {
    throw new InvalidProfileImage("The image is invalid or exceeds the supported dimensions.");
  }
}

export async function sendCloudinaryImage(buffer, config, send = fetch) {
  const { cloud, apiKey, secret } = config;
  if (!/^[a-z0-9_-]+$/i.test(cloud || "") || !apiKey || !secret) throw new Error("Upload configuration unavailable");
  const publicId = `mediconnect-profiles/${randomUUID()}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHash("sha256").update(`overwrite=false&public_id=${publicId}&timestamp=${timestamp}${secret}`).digest("hex");
  const form = new FormData();
  form.set("file", new Blob([buffer], { type: "image/webp" }), "profile.webp");
  form.set("api_key", apiKey);
  form.set("overwrite", "false");
  form.set("public_id", publicId);
  form.set("timestamp", timestamp);
  form.set("signature", signature);
  const response = await send(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: "POST", body: form, signal: AbortSignal.timeout(8000), redirect: "error",
  });
  if (!response.ok) throw new Error("Upload provider rejected request");
  const payload = await response.json();
  const url = cloudinaryDelivery(payload.secure_url);
  if (!url || !url.pathname.startsWith(`/${cloud}/image/upload/`) || !url.pathname.endsWith(`/${publicId}.webp`)) {
    throw new Error("Upload provider returned an invalid asset");
  }
  return url.href;
}
