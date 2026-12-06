import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { clinicClock, generateTimeSlots, isCalendarDate, isElapsedSlot, isPastDate, normalizeSlotTime } from "../lib/appointment-slots.js";
import { summarizeBilling } from "../lib/appointment-billing.js";
import { getLoginDestination, getPageRole } from "../lib/role-routing.js";
import { createAuthLimiter } from "../lib/auth-rate-limit.js";
import { clearLegacyAuthStorage } from "../lib/browser-session.js";
import { canBookDoctor, doctorState, verificationLabel } from "../lib/doctor-state.js";
import { canMoveStatus } from "../lib/appointment-transitions.js";
import { readJsonObject } from "../lib/request-body.js";
import { appointmentUpdateRules, patientProfileRules, validatedFields } from "../lib/validation.js";
import { cloudinaryDelivery, isNewProfileImage, profileImageSource } from "../lib/profile-image.js";
import { sanitizeProfileImage, sendCloudinaryImage } from "../services/profile-image-upload.js";
import { createRoleToken, isAllowedMutation, verifyRoleRequest } from "../lib/auth.js";
import jwt from "jsonwebtoken";
import { summarizeLatency } from "./load-metrics.mjs";

test("load metrics count only unexpected outcomes as errors and report nearest-rank percentiles", () => {
  const result = summarizeLatency([
    { status: 201, expected: true, ms: 40 },
    { status: 409, expected: true, ms: 90 },
    { status: "network", expected: false, ms: 110 },
    { status: 200, expected: true, ms: 10 },
  ], 200);
  assert.equal(result.requestsPerSecond, 20);
  assert.equal(result.statuses[409], 1);
  assert.deepEqual([result.p50, result.p95, result.p99, result.errorRate], [40, 110, 110, 0.25]);
});

test("expired expected-role cookies cannot borrow another role's active session", (t) => {
  const key = "synthetic-unit-signing-material";
  const prior = process.env.AUTH_SECRET;
  const priorAdmin = process.env.ADMIN_EMAIL;
  process.env.AUTH_SECRET = key;
  process.env.ADMIN_EMAIL = "unit-admin@example.test";
  t.after(() => {
    if (prior === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prior;
    if (priorAdmin === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = priorAdmin;
  });
  const roles = ["patient", "doctor", "admin"];
  const sessions = new Map(roles.map((role) => {
    const payload = { role, id: "1234567890abcdef12345678", email: `unit-${role}@example.test` };
    return [role, { signed: createRoleToken(payload), expired: jwt.sign(payload, key, { expiresIn: -1 }) }];
  }));
  for (const expected of roles) {
    const cookies = new Map(roles.map((role) => [role + "Token", {
      value: sessions.get(role)[role === expected ? "expired" : "signed"],
    }]));
    assert.equal(verifyRoleRequest({ headers: new Headers(), cookies }, expected), null);
    for (const other of roles.filter((role) => role !== expected)) {
      assert.equal(verifyRoleRequest({ headers: new Headers(), cookies }, other)?.role, other);
    }
    const headers = new Headers({ authorization: `Bearer ${sessions.get(expected).signed}` });
    assert.equal(verifyRoleRequest({ headers, cookies }, expected), null);
    assert.equal(verifyRoleRequest({ headers, cookies: new Map() }, expected)?.role, expected);
  }
});

test("browser mutations enforce the expected origin without trusting a forwarded host", (t) => {
  const priorOrigin = process.env.AUTH_ALLOWED_ORIGIN;
  delete process.env.AUTH_ALLOWED_ORIGIN;
  t.after(() => {
    if (priorOrigin === undefined) delete process.env.AUTH_ALLOWED_ORIGIN;
    else process.env.AUTH_ALLOWED_ORIGIN = priorOrigin;
  });
  const cookies = new Map([["patientToken", { value: "synthetic-cookie" }]]);
  const check = (values, roleCookies = cookies) => isAllowedMutation({
    method: "PATCH", headers: new Headers({ host: "clinic.example.test:8443", ...values }), cookies: roleCookies,
    nextUrl: new URL("https://server.example.test/api/profile"),
  });
  assert.equal(check({ origin: "https://clinic.example.test:8443", "sec-fetch-site": "same-origin" }), true);
  assert.equal(check({ origin: "https://outside.example.test", "x-forwarded-host": "outside.example.test" }), false);
  assert.equal(check({ origin: "https://clinic.example.test:8443", "sec-fetch-site": "cross-site" }), false);
  assert.equal(check({}), false);
  assert.equal(check({}, new Map()), true);
  process.env.AUTH_ALLOWED_ORIGIN = "https://public.example.test";
  assert.equal(check({ origin: "https://public.example.test" }), true);
  assert.equal(check({ origin: "https://clinic.example.test:8443" }), false);
});

test("profile photos reject disguised files and upload only sanitized images to the configured provider", async (t) => {
  const width = 1600, height = 1200;
  let seed = 137;
  const pixels = Buffer.alloc(width * height * 3).map((_, index) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const offset = Math.floor(index / 3);
    return 20 + Math.floor(180 * (offset % width) / width) + ((seed >>> 28) & 7);
  });
  const input = await sharp(pixels, { raw: { width, height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
  const clean = await sanitizeProfileImage(input, "image/jpeg");
  const { format, width: outputWidth, height: outputHeight } = await sharp(clean).metadata();
  assert.deepEqual([format, outputWidth, outputHeight], ["webp", 960, 720]);
  assert.ok(clean.length < input.length);
  t.diagnostic(`synthetic photo bytes before/after: ${input.length} -> ${clean.length}`);
  await assert.rejects(sanitizeProfileImage(input, "image/png"), /invalid/);
  await assert.rejects(sanitizeProfileImage(Buffer.from("<svg></svg>"), "image/png"), /invalid/);
  assert.equal(isNewProfileImage("https://127.0.0.1/photo.png"), false);
  assert.equal(isNewProfileImage("javascript:void(0)"), false);
  assert.equal(profileImageSource("http://old.example.test/doctor.jpg"), "http://old.example.test/doctor.jpg");
  assert.equal(cloudinaryDelivery("https://res.cloudinary.com/fixture/image/upload/v1/doctor.webp").host, "res.cloudinary.com");

  const config = { cloud: "fixture", apiKey: "synthetic-key", secret: "synthetic-secret" };
  const received = await sendCloudinaryImage(clean, config, async (url, { body, redirect }) => {
    assert.equal(url, "https://api.cloudinary.com/v1_1/fixture/image/upload");
    assert.equal(redirect, "error");
    const id = body.get("public_id");
    const signed = `overwrite=false&public_id=${id}&timestamp=${body.get("timestamp")}${config.secret}`;
    assert.equal(body.get("signature"), createHash("sha256").update(signed).digest("hex"));
    assert.equal(body.get("api_key"), config.apiKey);
    assert.equal(body.get("file").type, "image/webp");
    return Response.json({ secure_url: `https://res.cloudinary.com/fixture/image/upload/v1/${id}.webp` });
  });
  assert.match(received, /\/mediconnect-profiles\//);
  await assert.rejects(sendCloudinaryImage(clean, config, async () => Response.json({ secure_url: "https://elsewhere.example.test/image.webp" })), /invalid asset/);
});

test("JSON input is bounded and validators accept only typed allowlisted fields", async () => {
  const input = (body) => new Request("http://localhost", { method: "POST", body });
  assert.deepEqual(await readJsonObject(input('{"name":"Example"}')), { name: "Example" });
  for (const payload of ["[1]", "true", "null", "{", JSON.stringify({ text: "x".repeat(65536) })]) {
    assert.equal(await readJsonObject(input(payload)), null);
  }
  assert.deepEqual(validatedFields({ name: " Example ", role: "admin" }, patientProfileRules), { name: "Example" });
  assert.throws(() => validatedFields({ dob: "2000-02-30" }, patientProfileRules), /Invalid dob/);
  assert.throws(() => validatedFields({ name: { $ne: null } }, patientProfileRules), /Invalid name/);
  assert.throws(() => validatedFields({ rating: 5.5 }, appointmentUpdateRules), /Invalid rating/);
});

test("appointment transition policy keeps patient and doctor powers distinct", () => {
  for (const next of ["approved", "rejected", "completed"]) assert.equal(canMoveStatus("pending", next, "patient"), false);
  assert.equal(canMoveStatus("pending", "cancelled", "patient"), true);
  assert.equal(canMoveStatus("approved", "completed", "doctor"), true);
  assert.equal(canMoveStatus("pending", "completed", "doctor"), false);
  assert.equal(canMoveStatus("cancelled", "approved", "admin"), false);
});

test("doctor verification, access and appointment availability are independent", () => {
  assert.deepEqual(doctorState({}), { verification: "unrecorded", account: "active", availability: "Available" });
  assert.equal(verificationLabel("unrecorded"), "Verification not recorded");
  assert.equal(verificationLabel("verified"), "Listing approved by clinic admin");
  assert.equal(verificationLabel("pending"), "Listing approval pending");
  assert.equal(canBookDoctor({}), true);
  for (const verificationStatus of [undefined, "pending", "verified"]) {
    assert.equal(canBookDoctor({ verificationStatus, availability: "Unavailable" }), false);
    assert.equal(canBookDoctor({ verificationStatus, accountStatus: "suspended" }), false);
    assert.equal(canBookDoctor({ verificationStatus, accountStatus: "archived" }), false);
  }
  assert.equal(canBookDoctor({ verificationStatus: "pending" }), false);
  assert.equal(canBookDoctor({ verificationStatus: "verified" }), true);
});

test("default hours offer sixteen half-hour slots", () => {
  const slots = generateTimeSlots();
  assert.equal(slots.length, 16);
  assert.equal(slots[0], "09:00 AM");
  assert.equal(slots.at(-1), "04:30 PM");
});

test("slot labels cross noon correctly and exclude the closing time", () => {
  assert.deepEqual(generateTimeSlots("11:30 AM - 01:00 PM"), [
    "11:30 AM",
    "12:00 PM",
    "12:30 PM",
  ]);
});

test("past-date helper distinguishes past and future days", () => {
  assert.equal(isPastDate("2000-01-01"), true);
  assert.equal(isPastDate("2099-01-01"), false);
});

test("booking validates dates, schedules, canonical times, and the clinic clock", () => {
  assert.equal(isCalendarDate("2028-02-29"), true);
  assert.equal(isCalendarDate("2027-02-29"), false);
  assert.equal(isCalendarDate("2028-04-31"), false);
  assert.deepEqual(generateTimeSlots("09:00 AM - 09:15 AM"), []);
  assert.deepEqual(generateTimeSlots("13:00 AM - 17:00"), []);
  assert.deepEqual(generateTimeSlots("09:00 - 08:00"), []);
  assert.equal(normalizeSlotTime("13:00"), "01:00 PM");
  assert.equal(normalizeSlotTime("9:60 AM"), null);
  const clock = clinicClock(new Date("2027-01-01T20:30:00Z"));
  assert.deepEqual(clock, { date: "2027-01-02", minutes: 120 });
  assert.equal(isElapsedSlot("2027-01-02", "02:00 AM", clock), true);
  assert.equal(isElapsedSlot("2027-01-02", "02:30 AM", clock), false);
});

test("completed fee snapshots distinguish billed from confirmed collection", () => {
  assert.deepEqual(summarizeBilling([
    { status: "completed", fees: "$50", paymentStatus: "unpaid" },
    { status: "completed", fees: "$25.50", paymentStatus: "paid" },
    { status: "pending", fees: "$100", paymentStatus: "paid" },
    { status: "completed", fees: "INR 250", paymentStatus: "unpaid" },
  ]), { billed: "$75.5 / INR 250", collected: "$25.5" });
});

test("the installed Sharp binary can decode and resize a project image", async () => {
  const imagePath = fileURLToPath(new URL("../public/doctor.png", import.meta.url));
  const { data, info } = await sharp(imagePath)
    .resize(32, 32)
    .webp()
    .toBuffer({ resolveWithObject: true });

  assert.equal(info.width, 32);
  assert.equal(info.height, 32);
  assert.equal(info.format, "webp");
  assert.ok(data.length > 0);
});

test("regular doctor profiles are public while booking and workspaces have one role", () => {
  assert.equal(getPageRole("/doctors"), null);
  assert.equal(getPageRole("/doctors/dr-smoke"), null);
  assert.equal(getPageRole("/doctors/dr-smoke/book"), "patient");
  assert.equal(getPageRole("/doctors/dashboard"), "doctor");
  assert.equal(getPageRole("/doctor/login"), null);
  assert.equal(getPageRole("/admin-other"), null);
});

test("login return links remain same-origin and respect role boundaries", () => {
  const origin = "https://clinic.example.test";
  const target = "/doctors/dr-smoke/book?date=2027-01-04";
  assert.equal(getLoginDestination(target, "patient", origin), target);
  for (const unsafe of ["https://outside.example.test", "//outside.example.test", "/\\outside.example.test",
    "/admin/dashboard", "/api/profile", "/login?next=/appointments", "/%2Foutside.example.test"]) {
    assert.equal(getLoginDestination(unsafe, "patient", origin), "/appointments");
  }
});

test("auth throttles reset and independent accounts can still sign in", async () => {
  let now = 1;
  const buckets = new Map();
  const consume = async (key) => {
    const count = (buckets.get(key) || 0) + 1;
    buckets.set(key, count);
    return count;
  };
  const attempt = createAuthLimiter(consume, "synthetic-test-key", () => now);
  for (let i = 0; i < 10; i += 1) assert.equal(await attempt("login", "patient", "one@example.test"), 0);
  assert.ok(await attempt("login", "patient", "one@example.test") > 0);
  assert.equal(await attempt("login", "patient", "two@example.test"), 0);
  for (let i = 0; i < 5; i += 1) assert.equal(await attempt("signup", "doctor", "one@example.test"), 0);
  assert.ok(await attempt("signup", "doctor", "one@example.test") > 0);
  now += 15 * 60_000;
  assert.equal(await attempt("login", "patient", "one@example.test"), 0);
  assert.equal(await attempt("signup", "doctor", "one@example.test"), 0);
});

test("legacy auth keys are removed from both browser stores without clearing other data", (t) => {
  const makeStore = () => new Map([["doctorToken", "old"], ["adminToken", "old"], ["patientToken", "old"],
    ["userEmail", "old"], ["doctorEmail", "old"], ["theme", "dark"]]);
  const localStorage = makeStore();
  const sessionStorage = makeStore();
  t.mock.method(localStorage, "delete");
  t.mock.method(sessionStorage, "delete");
  const previous = globalThis.window;
  globalThis.window = {
    localStorage: { removeItem: (key) => localStorage.delete(key) },
    sessionStorage: { removeItem: (key) => sessionStorage.delete(key) },
  };
  try {
    clearLegacyAuthStorage();
    assert.deepEqual([...localStorage], [["theme", "dark"]]);
    assert.deepEqual([...sessionStorage], [["theme", "dark"]]);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
