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
function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (error.message || "").toLowerCase().includes("does not exist")
  );
}

function isUnknownEnumValueError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "22P02" ||
    (error.message || "").toLowerCase().includes("invalid input value for enum")
  );
}

function applyHeartbeatUpdate(
  supabase: SupabaseAdmin,
  deviceId: string,
  orgId: string,
  payload: Record<string, unknown>,
  select: string
) {
  return supabase
    .from("devices")
    .update(payload)
    .eq("id", deviceId)
    .eq("org_id", orgId)
    .select(select)
    .maybeSingle();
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
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    // Accept both the canonical snake_case payload and camelCase variants used
    // by older/AWK field naming so a field rename can never blank telemetry.
    const field = (snake: string, camel: string) => body[snake] ?? body[camel];

    // A heartbeat that reaches this route is proof of a live HTTPS path, so the
    // screen is present and internet-verified even if an older APK omits the
    // detailed connectivity keys. The alert marker is reset for the next outage.
    const nowIso = new Date().toISOString();
    const baseUpdate: Record<string, unknown> = {
      last_seen_at: nowIso,
      last_heartbeat_at: nowIso,
      offline_alert_sent_at: null,
      status: "online",
    };
    const connectivityUpdate: Record<string, unknown> = {
      activated_at: normalizedTimestamp(field("activated_at", "activatedAt")) ?? nowIso,
      wifi_connected: true,
      wifi_connected_at:
        normalizedTimestamp(field("wifi_connected_at", "wifiConnectedAt")) ?? nowIso,
      has_internet: true,
      internet_verified_at:
        normalizedTimestamp(field("internet_verified_at", "internetVerifiedAt")) ?? nowIso,
    };
    const eventType = normalizedEventType(field("event_type", "eventType"));

    const appVersion = field("app_version", "appVersion");
    const kioskCapability = field("kiosk_capability", "kioskCapability");
    const kioskActive = field("kiosk_active", "kioskActive");
    const currentItem = field("current_item", "currentItem");
    const storageFreeBytes = field("storage_free_bytes", "storageFreeBytes");
    const hardwareInfo = field("hardware_info", "hardwareInfo");
    const playbackState = field("playback_state", "playbackState");
    // v1.6.1 players report the actual ExoPlayer rendering state here. Older
    // players keep using playback_state, which remains supported below.
    const liveState = field("live_state", "liveState");

    if (appVersion !== undefined && appVersion !== null) baseUpdate.app_version = String(appVersion);
    if (kioskCapability !== undefined && kioskCapability !== null) {
      baseUpdate.kiosk_capability = String(kioskCapability);
    }
    if (typeof kioskActive === "boolean") baseUpdate.kiosk_active = kioskActive;
    if (currentItem) baseUpdate.current_item = currentItem;
    if (typeof storageFreeBytes === "number") baseUpdate.storage_free_bytes = storageFreeBytes;
    if (hardwareInfo) baseUpdate.hardware_info = hardwareInfo;
    if (typeof playbackState === "string") {
      const allowed = new Set(["idle", "syncing", "playing", "error"]);
      const normalized = playbackState.trim().toLowerCase();
      if (allowed.has(normalized)) baseUpdate.playback_state = normalized;
    }
    if (typeof liveState === "string") {
      const normalized = liveState.trim().toLowerCase();
      if (normalized === "playing" || normalized === "idle") {
        baseUpdate.playback_state = normalized;
      }
    }

    // Deployment-order resilient writes: keep the heartbeat (and its telemetry)
    // even when the connectivity/mute/enum migrations have not landed yet.
    const stableUpdate: Record<string, unknown> = { ...baseUpdate };
    delete stableUpdate.status;
    const fullPayload = { ...baseUpdate, ...connectivityUpdate };
    const attempts: Array<{ payload: Record<string, unknown>; select: string }> = [
      { payload: fullPayload, select: "kiosk_desired, paused, muted, is_muted" },
      { payload: fullPayload, select: "kiosk_desired, paused" },
      { payload: { ...stableUpdate, ...connectivityUpdate }, select: "kiosk_desired, paused" },
      { payload: stableUpdate, select: "kiosk_desired, paused" },
    ];

    let updateResult: Awaited<ReturnType<typeof applyHeartbeatUpdate>> | null = null;
    for (const attempt of attempts) {
      const result = await applyHeartbeatUpdate(
        supabase,
        device.id,
        device.org_id,
        attempt.payload,
        attempt.select
      );
      if (!result.error) {
        updateResult = result;
        break;
      }
      const recoverable =
        isMissingColumnError(result.error) || isUnknownEnumValueError(result.error);
      if (!recoverable) {
        return NextResponse.json(
          { error: { code: "DB_ERROR", message: result.error.message } },
          { status: 500 }
        );
      }
    }
    if (!updateResult) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: "Device update could not be applied" } },
        { status: 500 }
      );
    }
    const updated = (updateResult.data ?? null) as {
      kiosk_desired?: boolean | null;
      paused?: boolean | null;
      muted?: boolean | null;
      is_muted?: boolean | null;
    } | null;

    await recordHeartbeatSession(supabase, device.id, device.org_id, nowIso, eventType);

    const { count } = await supabase
      .from("device_commands")
      .select("id", { count: "exact", head: true })
      .eq("device_id", device.id)
      .eq("org_id", device.org_id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    let mutedRow: { muted?: boolean | null; is_muted?: boolean | null } | null =
      updated as unknown as typeof mutedRow;
    if (
      typeof mutedRow?.muted !== "boolean" &&
      typeof mutedRow?.is_muted !== "boolean"
    ) {
      const settings = await supabase
        .from("devices")
        .select("muted, is_muted")
        .eq("id", device.id)
        .eq("org_id", device.org_id)
        .maybeSingle();
      if (!settings.error) {
        mutedRow = settings.data as typeof mutedRow;
      }
    }
    const muted = resolveDeviceMuted({
      muted: typeof mutedRow?.muted === "boolean" ? mutedRow.muted : null,
      is_muted: typeof mutedRow?.is_muted === "boolean" ? mutedRow.is_muted : null,
    });

    return NextResponse.json({
      server_time: new Date().toISOString(),
      commands_pending: (count || 0) > 0,
      kiosk_desired: updated?.kiosk_desired ?? device.kiosk_desired ?? true,
      paused: updated?.paused ?? device.paused ?? false,
      playback_state: baseUpdate.playback_state ?? null,
      live_state: baseUpdate.playback_state ?? null,
      muted,
      is_muted: muted,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed heartbeat payload";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
