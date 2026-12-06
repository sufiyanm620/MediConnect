import { getAuthSecret } from "@/lib/auth";
import { createAuthLimiter } from "@/lib/auth-rate-limit";
import { connectDB } from "@/lib/mongodb";
import { operationEvent } from "@/lib/operations";

const collections = new Map();
export const accountSessionCollection = "account_sessions";
const sessionId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isSessionId(value) {
  return typeof value === "string" && sessionId.test(value);
}

export async function authCollection(name) {
  if (!collections.has(name)) {
    const ready = (async () => {
      const mongoose = await connectDB();
      const collection = mongoose.connection.db.collection(name);
      if (process.env.MONGODB_AUTO_INDEX !== "false") {
        await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      }
      return collection;
    })().catch((error) => {
      collections.delete(name);
      throw error;
    });
    collections.set(name, ready);
  }
  return collections.get(name);
}

async function consume(key, expiresAt) {
  const buckets = await authCollection("auth_rate_limits");
  const options = { returnDocument: "after", projection: { count: 1 } };
  const filter = { _id: key };
  let bucket;
  try {
    bucket = await buckets.findOneAndUpdate(
      filter, { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { ...options, upsert: true }
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
    bucket = await buckets.findOneAndUpdate(filter, { $inc: { count: 1 } }, options);
  }
  if (!bucket) throw new Error("Authentication counter unavailable");
  return bucket.count;
}

export async function limitAuth(action, role, email) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const secret = getAuthSecret();
    if (!secret) throw new Error("Authentication unavailable");
    const retryAfter = await createAuthLimiter(consume, secret)(action, role, email);
    if (!retryAfter) return null;
    operationEvent("auth_throttled", { action, role });
    return Response.json({ error: "Too many attempts. Please try again later." }, {
      status: 429, headers: { ...headers, "Retry-After": String(retryAfter) },
    });
  } catch {
    operationEvent("auth_store_unavailable", { action, role });
    return Response.json({ error: "Authentication temporarily unavailable" }, { status: 503, headers });
  }
}
