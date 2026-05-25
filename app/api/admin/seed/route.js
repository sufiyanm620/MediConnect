import { NextResponse } from "next/server";
import { getAuthSecret } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({
    adminEmailConfigured: Boolean(process.env.ADMIN_EMAIL),
    adminPasswordConfigured: Boolean(process.env.ADMIN_PASSWORD),
    authSecretConfigured: Boolean(getAuthSecret()),
    requiredEnv: ["ADMIN_EMAIL", "ADMIN_PASSWORD", "AUTH_SECRET"],
  });
}
