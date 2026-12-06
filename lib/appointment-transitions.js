export function canMoveStatus(currentStatus, nextStatus, actor) {
  if (actor === "patient") {
    return nextStatus === "cancelled" && ["pending", "approved"].includes(currentStatus);
  }

  if (nextStatus === "approved" || nextStatus === "rejected") {
    return currentStatus === "pending";
  }

  if (nextStatus === "completed") {
    return currentStatus === "approved";
  }

  if (nextStatus === "cancelled") {
    return ["pending", "approved"].includes(currentStatus);
  }

  return false;
}
