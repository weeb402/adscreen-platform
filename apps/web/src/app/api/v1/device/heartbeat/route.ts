import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { resolveDeviceMuted } from "@/lib/device/settings";

/** A ping gap over 60 seconds ends the previous online session. */
const SESSION_GAP_MS = 60_000;

type SupabaseAdmin = ReturnType<typeof createAdminClient>;

/**
 * Maintains one open online session per device. Sessions are the single source
 * of truth for SCREEN RUNTIME / UPTIME; hardware boot time is never used.
 */
async function recordHeartbeatSession(
  supabase: SupabaseAdmin,
  deviceId: string,
  orgId: string,
  nowIso: string
): Promise<void> {
  try {
    const { data: active, error: activeError } = await supabase
      .from("device_sessions")
      .select("id, started_at, last_ping_at")
      .eq("device_id", deviceId)
      .is("ended_at", null)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (activeError) {
      console.warn("Session lookup failed:", activeError.message);
      return;
    }

    const startNewSession = async () => {
      const { error } = await supabase.from("device_sessions").insert({
        device_id: deviceId,
        org_id: orgId,
        started_at: nowIso,
        last_ping_at: nowIso,
        status: "online",
        duration_seconds: 0,
      });
      if (error) console.warn("Session insert failed:", error.message);
    };

    if (!active) {
      await startNewSession();
      return;
    }

    const startedAt = Date.parse(active.started_at);
    const lastPingAt = Date.parse(active.last_ping_at || active.started_at);
    const now = Date.parse(nowIso);
    const gapMs = Number.isFinite(lastPingAt) ? now - lastPingAt : SESSION_GAP_MS + 1;

    if (gapMs > SESSION_GAP_MS) {
      const endedAt = Number.isFinite(lastPingAt) ? active.last_ping_at || active.started_at : nowIso;
      const closedDuration = Math.max(
        0,
        Math.round((Date.parse(endedAt) - startedAt) / 1000)
      );
      const { error: closeError } = await supabase
        .from("device_sessions")
        .update({
          ended_at: endedAt,
          last_ping_at: endedAt,
          status: "offline",
          duration_seconds: closedDuration,
          updated_at: nowIso,
        })
        .eq("id", active.id)
        .eq("device_id", deviceId)
        .is("ended_at", null);
      if (closeError) console.warn("Session close failed:", closeError.message);
      await startNewSession();
      return;
    }

    const { error: updateError } = await supabase
      .from("device_sessions")
      .update({
        last_ping_at: nowIso,
        duration_seconds: Math.max(0, Math.round((now - startedAt) / 1000)),
        updated_at: nowIso,
      })
      .eq("id", active.id)
      .eq("device_id", deviceId);
    if (updateError) console.warn("Session update failed:", updateError.message);
  } catch (error) {
    // Session tracking must never take a screen offline.
    console.warn("Heartbeat session tracking unavailable:", error);
  }
}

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
      .select("kiosk_desired, paused, muted, is_muted")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: updateError.message } },
        { status: 500 }
      );
    }

    await recordHeartbeatSession(supabase, device.id, device.org_id, nowIso);

    const { count } = await supabase
      .from("device_commands")
      .select("id", { count: "exact", head: true })
      .eq("device_id", device.id)
      .eq("org_id", device.org_id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    const muted = resolveDeviceMuted({
      muted: typeof updated?.muted === "boolean" ? updated.muted : null,
      is_muted: typeof updated?.is_muted === "boolean" ? updated.is_muted : null,
    });

    return NextResponse.json({
      server_time: new Date().toISOString(),
      commands_pending: (count || 0) > 0,
      kiosk_desired: updated?.kiosk_desired ?? device.kiosk_desired ?? true,
      paused: updated?.paused ?? device.paused ?? false,
      muted,
      is_muted: muted,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed heartbeat payload";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
