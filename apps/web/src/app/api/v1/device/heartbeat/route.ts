import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { resolveDeviceMuted } from "@/lib/device/settings";

/** A ping gap over 60 seconds ends the previous online session. */
const SESSION_GAP_MS = 60_000;

/** Only these connection transitions are written to the session history. */
const SESSION_EVENT_TYPES = new Set([
  "heartbeat",
  "boot",
  "app_start",
  "wifi_connected",
  "wifi_lost",
  "internet_verified",
  "internet_lost",
]);

type SupabaseAdmin = ReturnType<typeof createAdminClient>;

/** Accepts ISO-8601 UTC timestamps only; malformed values are ignored. */
function normalizedTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function normalizedEventType(value: unknown): string {
  return typeof value === "string" && SESSION_EVENT_TYPES.has(value.trim())
    ? value.trim()
    : "heartbeat";
}

/** Connectivity columns are optional until the v1.5.0 migration is applied. */
function isMissingColumnError(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (error.message || "").toLowerCase().includes("does not exist")
  );
}

/**
 * Maintains one open online session per device. Sessions are the single source
 * of truth for SCREEN RUNTIME / UPTIME; hardware boot time is never used.
 * `eventType` records the connection transition that produced the heartbeat.
 */
async function recordHeartbeatSession(
  supabase: SupabaseAdmin,
  deviceId: string,
  orgId: string,
  nowIso: string,
  eventType: string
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
      const insertSession = (payload: Record<string, unknown>) =>
        supabase.from("device_sessions").insert(payload);
      const base = {
        device_id: deviceId,
        org_id: orgId,
        started_at: nowIso,
        last_ping_at: nowIso,
        status: "online",
        duration_seconds: 0,
      };
      let { error } = await insertSession({ ...base, event_type: eventType });
      if (error && isMissingColumnError(error)) {
        // Same deployment-order guard as the devices table above.
        ({ error } = await insertSession(base));
      }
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

    const sessionUpdate = {
      last_ping_at: nowIso,
      duration_seconds: Math.max(0, Math.round((now - startedAt) / 1000)),
      updated_at: nowIso,
    };
    const updateSession = (payload: Record<string, unknown>) =>
      supabase
        .from("device_sessions")
        .update(payload)
        .eq("id", active.id)
        .eq("device_id", deviceId);
    let { error: updateError } = await updateSession(
      eventType !== "heartbeat"
        ? { ...sessionUpdate, event_type: eventType }
        : sessionUpdate
    );
    if (updateError && eventType !== "heartbeat" && isMissingColumnError(updateError)) {
      ({ error: updateError } = await updateSession(sessionUpdate));
    }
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
    const baseUpdate: Record<string, unknown> = {
      last_seen_at: nowIso,
      last_heartbeat_at: nowIso,
      offline_alert_sent_at: null,
    };
    // Older APKs send none of these keys, so their heartbeats stay unchanged.
    const connectivityUpdate: Record<string, unknown> = {};
    const eventType = normalizedEventType(body.event_type);

    const activatedAt = normalizedTimestamp(body.activated_at);
    if (activatedAt) connectivityUpdate.activated_at = activatedAt;
    if (typeof body.wifi_connected === "boolean") {
      connectivityUpdate.wifi_connected = body.wifi_connected;
    }
    const wifiConnectedAt = normalizedTimestamp(body.wifi_connected_at);
    if (wifiConnectedAt) connectivityUpdate.wifi_connected_at = wifiConnectedAt;
    if (typeof body.has_internet === "boolean") {
      connectivityUpdate.has_internet = body.has_internet;
    }
    const internetVerifiedAt = normalizedTimestamp(body.internet_verified_at);
    if (internetVerifiedAt) connectivityUpdate.internet_verified_at = internetVerifiedAt;

    if (body.app_version) baseUpdate.app_version = String(body.app_version);
    if (body.kiosk_capability) baseUpdate.kiosk_capability = String(body.kiosk_capability);
    if (typeof body.kiosk_active === "boolean") baseUpdate.kiosk_active = body.kiosk_active;
    if (body.current_item) baseUpdate.current_item = body.current_item;
    if (typeof body.storage_free_bytes === "number") {
      baseUpdate.storage_free_bytes = body.storage_free_bytes;
    }
    if (body.hardware_info) baseUpdate.hardware_info = body.hardware_info;
    if (typeof body.playback_state === "string") {
      const allowed = new Set(["idle", "syncing", "playing", "error"]);
      const playbackState = body.playback_state.trim().toLowerCase();
      if (allowed.has(playbackState)) {
        baseUpdate.playback_state = playbackState;
      }
    }

    // Return the persisted kiosk_desired value so the client never receives
    // `undefined` (which previously caused accidental kiosk exits).
    const applyUpdate = (payload: Record<string, unknown>) =>
      supabase
        .from("devices")
        .update(payload)
        .eq("id", device.id)
        .eq("org_id", device.org_id)
        .select("kiosk_desired, paused, muted, is_muted")
        .maybeSingle();

    let updateResult = await applyUpdate({ ...baseUpdate, ...connectivityUpdate });
    if (
      Object.keys(connectivityUpdate).length > 0 &&
      updateResult.error &&
      isMissingColumnError(updateResult.error)
    ) {
      // Deployment ordering: accept the heartbeat even if the migration has
      // not reached this environment yet.
      updateResult = await applyUpdate(baseUpdate);
    }

    const { data: updated, error: updateError } = updateResult;
    if (updateError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: updateError.message } },
        { status: 500 }
      );
    }

    await recordHeartbeatSession(supabase, device.id, device.org_id, nowIso, eventType);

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
