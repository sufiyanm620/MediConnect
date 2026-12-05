export const activeBookingStatuses = ["pending", "approved"];
export const slotKeyIndex = {
  name: "bookingSlotKey_1",
  unique: true,
  partialFilterExpression: { bookingSlotKey: { $exists: true } },
};

export function hasSlotKeyIndex(indexes) {
  return indexes.some((index) => index.name === slotKeyIndex.name &&
    index.unique === true && Object.keys(index.key).length === 1 &&
    index.key.bookingSlotKey === 1 &&
    Object.keys(index.partialFilterExpression || {}).length === 1 &&
    Object.keys(index.partialFilterExpression?.bookingSlotKey || {}).length === 1 &&
    index.partialFilterExpression.bookingSlotKey.$exists === true);
}

export function buildBookingSlotKey(doctorId, date, time) {
  return `${doctorId}:${date}:${time}`;
}
