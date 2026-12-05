export const defaultClinicTimezone = "Asia/Kolkata";
const defaultSchedule = "09:00 AM - 05:00 PM";

export function slotMinutes(value) {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (minute > 59 || (period ? hour < 1 || hour > 12 : hour > 23)) return null;
  if (period) hour = (hour % 12) + (period === "PM" ? 12 : 0);
  return hour * 60 + minute;
}

function formatMinutes(value) {
  const hour = Math.floor(value / 60);
  const minute = String(value % 60).padStart(2, "0");
  return `${String(hour % 12 || 12).padStart(2, "0")}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
}

export function normalizeSlotTime(value) {
  const minutes = slotMinutes(value);
  return minutes === null ? null : formatMinutes(minutes);
}

export function generateTimeSlots(range = defaultSchedule) {
  if (typeof range !== "string" && range != null) return [];
  const parts = (range?.trim() || defaultSchedule).split(/\s*-\s*/);
  if (parts.length !== 2) return [];
  const [start, end] = parts.map(slotMinutes);
  if (start === null || end === null || end <= start) return [];
  const slots = [];
  for (let current = start; current + 30 <= end; current += 30) slots.push(formatMinutes(current));
  return slots;
}

export function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function clinicClock(now = new Date(), timeZone = defaultClinicTimezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export function isPastDate(date, clock = clinicClock()) {
  return date < clock.date;
}

export function isElapsedSlot(date, time, clock = clinicClock()) {
  const minutes = slotMinutes(time);
  return isPastDate(date, clock) || (date === clock.date && minutes !== null && minutes <= clock.minutes);
}

export function nextClinicDates(date, count = 30) {
  if (!isCalendarDate(date)) return [];
  return Array.from({ length: count }, (_, day) => {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() + day);
    return value.toISOString().slice(0, 10);
  });
}

export const appointmentTimeSlots = generateTimeSlots();
