export const activeBookingStatuses = ["pending", "approved"];
export const slotKeyIndex = {
  name: "bookingSlotKey_1",
  unique: true,
  partialFilterExpression: { bookingSlotKey: { $exists: true } },
};

export function hasSlotKeyIndex(indexes) {
  return indexes.some((index) => index.name === slotKeyIndex.name &&
    index.unique === true && (!index.collation || index.collation.locale === "simple") && Object.keys(index.key).length === 1 &&
    index.key.bookingSlotKey === 1 &&
    Object.keys(index.partialFilterExpression || {}).length === 1 &&
    Object.keys(index.partialFilterExpression?.bookingSlotKey || {}).length === 1 &&
    index.partialFilterExpression.bookingSlotKey.$exists === true);
}

export function buildBookingSlotKey(doctorId, date, time) {
  return `${doctorId}:${date}:${time}`;
}
import { isCalendarDate, normalizeSlotTime } from "./appointment-slots.js";


export function canonicalBookingSlot(appointment) {
  const { doctorId, appointmentDate, date, appointmentTime, time } = appointment;
  const chosenDate = appointmentDate || date;
  const chosenTime = normalizeSlotTime(appointmentTime || time);
  if (typeof doctorId !== "string" || !/^[a-f0-9]{24}$/.test(doctorId) ||
      !isCalendarDate(chosenDate) || !chosenTime ||
      (appointmentDate && date && appointmentDate !== date) ||
      (appointmentTime && time && chosenTime !== normalizeSlotTime(time))) return null;
  return { doctorId, date: chosenDate, time: chosenTime, key: buildBookingSlotKey(doctorId, chosenDate, chosenTime) };
}
