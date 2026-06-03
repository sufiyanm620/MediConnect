function toMinutes(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);

  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]?.toUpperCase();

  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

function formatMinutes(value) {
  const hours24 = Math.floor(value / 60);
  const minutes = value % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;

  return `${String(hours12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${period}`;
}

export function generateTimeSlots(range = "09:00 AM - 05:00 PM") {
  const [startText, endText] = String(range || "").split(/\s*-\s*/);
  const start = toMinutes(startText) ?? 9 * 60;
  const end = toMinutes(endText) ?? 17 * 60;
  const slots = [];

  for (let current = start; current < end; current += 30) {
    slots.push(formatMinutes(current));
  }

  return slots.length ? slots : [formatMinutes(start)];
}

export const appointmentTimeSlots = generateTimeSlots();

export function isPastDate(date) {
  const today = new Date().toISOString().slice(0, 10);
  return date < today;
}
