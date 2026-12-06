const events = new Set([
  "booking_conflict", "booking_index_unavailable", "booking_model_init_failed", "booking_topology_unavailable", "transaction_failed",
  "auth_throttled", "auth_store_unavailable", "admin_sessions_unavailable", "account_sessions_unavailable", "auth_operation_failed",
  "readiness_failed", "profile_upload_unavailable",
]);
const roles = new Set(["patient", "doctor", "admin"]);
const actions = new Set(["login", "signup", "upload"]);

export function operationEvent(event, { role, action } = {}) {
  if (!events.has(event)) return;
  console.warn(JSON.stringify({ level: "warn", event, time: new Date().toISOString(),
    ...(roles.has(role) && { role }), ...(actions.has(action) && { action }) }));
}
