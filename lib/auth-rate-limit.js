import { createHmac } from "node:crypto";

const minute = 60_000;
const limits = {
  login: { account: 10, total: 200 },
  signup: { account: 5, total: 80 },
  upload: { account: 5, total: 60 },
};

export function createAuthLimiter(consume, secret, now = Date.now) {
  async function check(key, limit, window, time) {
    const starts = Math.floor(time / window) * window;
    const expires = starts + window;
    const count = await consume(`${key}:${starts}`, new Date(expires));
    return count > limit ? Math.max(1, Math.ceil((expires - time) / 1000)) : 0;
  }

  return async (action, role, email) => {
    const time = now();
    const policy = limits[action];
    const prefix = `${action}:${role}`;
    const retry = await check(prefix, policy.total, minute, time);
    if (retry) return retry;
    const identity = createHmac("sha256", secret).update(email).digest("hex");
    return check(`${prefix}:${identity}`, policy.account, 15 * minute, time);
  };
}
