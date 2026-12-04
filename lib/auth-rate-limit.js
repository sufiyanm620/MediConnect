import { createHash } from "node:crypto";

const minute = 60_000;
const limits = {
  login: { account: 10, total: 200 },
  signup: { account: 5, total: 80 },
};

export function createAuthLimiter(now = Date.now) {
  const buckets = new Map();
  let sweepAt = 0;

  function attempt(key, limit, window, time) {
    const previous = buckets.get(key);
    const bucket = previous?.expires > time ? previous : { count: 0, expires: time + window };
    if (bucket.count >= limit) return Math.ceil((bucket.expires - time) / 1000);
    bucket.count += 1;
    buckets.set(key, bucket);
    return 0;
  }

  return (action, role, email) => {
    const time = now();
    if (time >= sweepAt) {
      for (const [key, bucket] of buckets) {
        if (bucket.expires <= time) buckets.delete(key);
      }
      sweepAt = time + minute;
    }

    const policy = limits[action];
    const prefix = `${action}:${role}`;
    const retry = attempt(prefix, policy.total, minute, time);
    if (retry) return retry;
    const identity = createHash("sha256").update(email).digest("hex");
    return attempt(`${prefix}:${identity}`, policy.account, 15 * minute, time);
  };
}

const limiter = (globalThis.mediConnectAuthLimiter ??= createAuthLimiter());

export function limitAuth(action, role, email) {
  const retryAfter = limiter(action, role, email);
  if (!retryAfter) return null;
  return Response.json({ error: "Too many attempts. Please try again later." }, {
    status: 429,
    headers: { "Retry-After": String(retryAfter), "Cache-Control": "private, no-store" },
  });
}
