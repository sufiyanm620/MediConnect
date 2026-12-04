import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { generateTimeSlots, isPastDate } from "../lib/appointment-slots.js";
import { getLoginDestination, getPageRole } from "../lib/role-routing.js";
import { createAuthLimiter } from "../lib/auth-rate-limit.js";
import { clearLegacyAuthStorage } from "../lib/browser-session.js";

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

test("auth throttles reset and independent accounts can still sign in", () => {
  let now = 1;
  const attempt = createAuthLimiter(() => now);
  for (let i = 0; i < 10; i += 1) assert.equal(attempt("login", "patient", "one@example.test"), 0);
  assert.ok(attempt("login", "patient", "one@example.test") > 0);
  assert.equal(attempt("login", "patient", "two@example.test"), 0);
  for (let i = 0; i < 5; i += 1) assert.equal(attempt("signup", "doctor", "one@example.test"), 0);
  assert.ok(attempt("signup", "doctor", "one@example.test") > 0);
  now += 15 * 60_000;
  assert.equal(attempt("login", "patient", "one@example.test"), 0);
  assert.equal(attempt("signup", "doctor", "one@example.test"), 0);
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
