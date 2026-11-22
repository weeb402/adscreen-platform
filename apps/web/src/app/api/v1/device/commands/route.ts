import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();
  const nowIso = new Date().toISOString();

  // Fetch pending, unexpired commands scoped to the authenticated device.
  const { data: commands, error } = await supabase
    .from("device_commands")
    .select("id, type, payload, created_at, expires_at")
    .eq("device_id", device.id)
    .eq("org_id", device.org_id)
    .eq("status", "pending")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 500 });
  }

  // Retrieval is not delivery proof. Commands remain pending until the device
  // posts an acknowledgement to the ack endpoint.
  return NextResponse.json({ commands: commands || [] });
}
