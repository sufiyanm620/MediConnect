export const appointmentTimeSlots = [
  "09:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "02:00 PM",
  "03:00 PM",
  "04:00 PM",
  "05:00 PM",
];

export function isPastDate(date) {
  const today = new Date().toISOString().slice(0, 10);
  return date < today;
}
