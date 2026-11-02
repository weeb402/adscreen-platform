import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateDeviceRequest } from "@/lib/device/auth";

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const deviceIdHeader = request.headers.get("x-device-id");

  const auth = await authenticateDeviceRequest(authHeader, deviceIdHeader);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.error.status });
  }

  const device = auth.device!;
  const supabase = await createClient();

  try {
    const body = await request.json();

    // Truthful reporting: record what the device actual OS reports
    const updatePayload: Record<string, unknown> = {
      last_seen_at: new Date().toISOString(),
    };

    if (body.app_version) updatePayload.app_version = String(body.app_version);
    if (body.kiosk_capability) updatePayload.kiosk_capability = String(body.kiosk_capability);
    if (typeof body.kiosk_active === "boolean") updatePayload.kiosk_active = body.kiosk_active;
    if (body.current_item) updatePayload.current_item = body.current_item;
    if (typeof body.storage_free_bytes === "number") updatePayload.storage_free_bytes = body.storage_free_bytes;
    if (body.hardware_info) updatePayload.hardware_info = body.hardware_info;

    await supabase.from("devices").update(updatePayload).eq("id", device.id);

    // Check if commands are pending
    const { count } = await supabase
      .from("device_commands")
      .select("id", { count: "exact", head: true })
      .eq("device_id", device.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    return NextResponse.json({
      server_time: new Date().toISOString(),
      commands_pending: (count || 0) > 0,
      kiosk_desired: updatePayload.kiosk_desired,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed heartbeat payload";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
