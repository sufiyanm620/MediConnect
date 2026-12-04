import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { generateTimeSlots, isPastDate } from "../lib/appointment-slots.js";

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
