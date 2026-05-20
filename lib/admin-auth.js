import { createRoleToken, verifyRoleRequest } from "@/lib/auth";

export function createAdminToken(email) {
  return createRoleToken({ role: "admin", email });
}

export function verifyAdminRequest(req) {
  return Boolean(verifyRoleRequest(req, "admin", "adminToken"));
}
