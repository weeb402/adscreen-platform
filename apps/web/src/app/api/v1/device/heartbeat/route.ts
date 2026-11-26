import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

export async function POST(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

  try {
    const body = await request.json();

    // Truthful reporting: record what the device actually reports. Setting the
    // alert marker to null re-arms offline alerting for the next outage.
    const nowIso = new Date().toISOString();
    const updatePayload: Record<string, unknown> = {
      last_seen_at: nowIso,
      last_heartbeat_at: nowIso,
      offline_alert_sent_at: null,
    };

    if (body.app_version) updatePayload.app_version = String(body.app_version);
    if (body.kiosk_capability) updatePayload.kiosk_capability = String(body.kiosk_capability);
    if (typeof body.kiosk_active === "boolean") updatePayload.kiosk_active = body.kiosk_active;
    if (body.current_item) updatePayload.current_item = body.current_item;
    if (typeof body.storage_free_bytes === "number") {
      updatePayload.storage_free_bytes = body.storage_free_bytes;
    }
    if (body.hardware_info) updatePayload.hardware_info = body.hardware_info;
    if (typeof body.playback_state === "string") {
      const allowed = new Set(["idle", "syncing", "playing", "error"]);
      const playbackState = body.playback_state.trim().toLowerCase();
      if (allowed.has(playbackState)) {
        updatePayload.playback_state = playbackState;
      }
    }

    // Return the persisted kiosk_desired value so the client never receives
    // `undefined` (which previously caused accidental kiosk exits).
    const { data: updated, error: updateError } = await supabase
      .from("devices")
      .update(updatePayload)
      .eq("id", device.id)
      .eq("org_id", device.org_id)
      .select("kiosk_desired, paused")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: updateError.message } },
        { status: 500 }
      );
    }

    const { count } = await supabase
      .from("device_commands")
      .select("id", { count: "exact", head: true })
      .eq("device_id", device.id)
      .eq("org_id", device.org_id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    return NextResponse.json({
      server_time: new Date().toISOString(),
      commands_pending: (count || 0) > 0,
      kiosk_desired: updated?.kiosk_desired ?? device.kiosk_desired ?? true,
      paused: updated?.paused ?? device.paused ?? false,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed heartbeat payload";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
