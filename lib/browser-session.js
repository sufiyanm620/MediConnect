import { rolePages } from "./role-routing.js";

const legacyKeys = ["doctorToken", "adminToken", "patientToken", "doctorEmail", "userEmail"];

export function clearLegacyAuthStorage() {
  for (const kind of ["localStorage", "sessionStorage"]) {
    try {
      for (const key of legacyKeys) window[kind].removeItem(key);
    } catch {
      // Storage can be unavailable in privacy-restricted browsers.
    }
  }
}

export async function logoutRole(role) {
  const routes = { patient: "/api/users", doctor: "/api/doctors/login", admin: "/api/admin/login" };
  const response = await fetch(routes[role], { method: "DELETE" });
  if (!response.ok) throw new Error("Unable to sign out");
  clearLegacyAuthStorage();
  window.location.assign(rolePages[role].login);
}
