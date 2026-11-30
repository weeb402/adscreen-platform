import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { isEnrolledDeviceStatus } from "@/lib/device/status";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RawImpression = {
  event_id?: unknown;
  idempotency_key?: unknown;
  media_id?: unknown;
  media_title?: unknown;
  media_type?: unknown;
  started_at?: unknown;
  ended_at?: unknown;
  duration_ms?: unknown;
  actual_play_ms?: unknown;
  device_online_during_play?: unknown;
  total_screen_runtime_ms?: unknown;
  play_count?: unknown;
};

type ImpressionRecord = {
  org_id: string;
  device_id: string;
  idempotency_key: string;
  event_id: string;
  media_id: string;
  media_title: string;
  media_type: string;
  started_at: string;
  ended_at: string;
  duration_ms: number;
  actual_play_ms: number;
  device_online_during_play: boolean;
  total_screen_runtime_ms: number;
  play_count: number;
  completed: boolean;
  received_at: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeTimestamp(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const numeric = Number(value.trim());
    return new Date(numeric < 1e12 ? numeric * 1000 : numeric).toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function nonNegativeInt(value: unknown, fallback = 0): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : fallback;
}

function asText(value: unknown, max = 300): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : "";
}

function sanitize(raw: RawImpression, orgId: string, deviceId: string): ImpressionRecord | null {
  const mediaId = asText(raw.media_id, 200);
  if (!UUID_PATTERN.test(mediaId)) return null;

  // The client normally supplies event_id. Generate one when an older player
  // only sends a custom idempotency key, and vice versa, so a play can never be
  // dropped for lacking an identifier.
  const suppliedKey = asText(raw.idempotency_key, 200);
  const suppliedEventId = asText(raw.event_id, 200);
  const eventId = suppliedEventId || suppliedKey || randomUUID();
  const idempotencyKey = suppliedKey || suppliedEventId || eventId;

  const startedAt = normalizeTimestamp(raw.started_at);
  const endedAt = normalizeTimestamp(raw.ended_at || raw.started_at);
  const durationMs = nonNegativeInt(raw.duration_ms);
  const actualMs = Math.min(
    nonNegativeInt(raw.actual_play_ms),
    durationMs || Number.MAX_SAFE_INTEGER
  );
  const mediaType =
    raw.media_type === "video" ||
    raw.media_type === "image" ||
    raw.media_type === "website" ||
    raw.media_type === "url" ||
    raw.media_type === "instagram"
      ? raw.media_type
      : "image";

  return {
    org_id: orgId,
    device_id: deviceId,
    idempotency_key: idempotencyKey,
    event_id: eventId,
    media_id: mediaId,
    media_title: asText(raw.media_title) || "Ad",
    media_type: mediaType,
    started_at: startedAt,
    ended_at: endedAt < startedAt ? startedAt : endedAt,
    duration_ms: durationMs,
    actual_play_ms: actualMs,
    device_online_during_play: raw.device_online_during_play === true,
    total_screen_runtime_ms: nonNegativeInt(raw.total_screen_runtime_ms),
    play_count: Math.max(1, nonNegativeInt(raw.play_count, 1)),
    completed: true,
    received_at: new Date().toISOString(),
  };
}

function isConflictTargetError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = (error.message || "").toLowerCase();
  return (
    error.code === "42P10" ||
    message.includes("no unique constraint") ||
    message.includes("no unique or exclusion constraint") ||
    message.includes("conflict target")
  );
}

/** PostgREST returns no rows for `ignoreDuplicates`; those are acknowledged. */
async function persistPlaybackLogs(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  deviceId: string,
  records: ImpressionRecord[]
): Promise<{
  acceptedIds: string[];
  duplicateIds: string[];
  error?: { message: string };
}> {
  const ids = records.map((record) => record.event_id);

  for (const onConflict of ["device_id,idempotency_key", "device_id,event_id"]) {
    const { error } = await supabase
      .from("playback_logs")
      .upsert(records, { onConflict, ignoreDuplicates: true });
    if (!error) return { acceptedIds: ids, duplicateIds: [] };
    if (!isConflictTargetError(error)) return { acceptedIds: [], duplicateIds: [], error };
  }

  // Environments that lack both unique indexes get an explicit read-then-insert.
  const keys = records.map((record) => record.idempotency_key);
  const { data: existing, error: lookupError } = await supabase
    .from("playback_logs")
    .select("idempotency_key")
    .eq("device_id", deviceId)
    .in("idempotency_key", keys);
  if (lookupError) return { acceptedIds: [], duplicateIds: [], error: lookupError };

  const known = new Set(
    (existing || []).map((row: { idempotency_key?: string }) => row.idempotency_key)
  );
  const fresh = records.filter((record) => !known.has(record.idempotency_key));
  const duplicateIds = records
    .filter((record) => known.has(record.idempotency_key))
    .map((record) => record.event_id);
  if (fresh.length === 0) return { acceptedIds: [], duplicateIds };

  const { error: insertError } = await supabase.from("playback_logs").insert(fresh);
  if (insertError) return { acceptedIds: [], duplicateIds: [], error: insertError };
  return { acceptedIds: fresh.map((record) => record.event_id), duplicateIds };
}

/**
 * Canonical Proof-of-Play ingestion.
 *
 * `public.devices` is authoritative for org_id and enrollment status. Every
 * event receives an idempotency_key (derived from event_id when omitted) before
 * it reaches `public.playback_logs`, so a 200 response always means the play is
 * countable by the /client and /admin analytics RPCs.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const supabase = createAdminClient();
  const { data: device, error: deviceError } = await supabase
    .from("devices")
    .select("id, org_id, status")
    .eq("id", auth.device.id)
    .eq("org_id", auth.device.org_id)
    .in("status", ["active", "online"])
    .maybeSingle();

  if (deviceError) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "DEVICE_LOOKUP_FAILED", message: deviceError.message },
      },
      { status: 500 }
    );
  }
  if (!device || !isEnrolledDeviceStatus(device.status)) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "DEVICE_NOT_ENROLLED", message: "Device is not enrolled" },
      },
      { status: 403 }
    );
  }

  const orgId = device.org_id;
  const deviceId = device.id;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      events?: unknown[];
      event?: unknown;
    } & RawImpression;
    const rawEvents = Array.isArray(body.events)
      ? (body.events as RawImpression[])
      : body.event || body.event_id || body.media_id
        ? [body as RawImpression]
        : [];

    if (rawEvents.length === 0) {
      return NextResponse.json({ ok: true, received: 0, accepted_event_ids: [] });
    }
    if (rawEvents.length > 100) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "BATCH_TOO_LARGE",
            message: "A maximum of 100 proof-of-play events per request is allowed.",
          },
        },
        { status: 400 }
      );
    }

    const sanitized = rawEvents.map((raw) => sanitize(raw, orgId, deviceId));
    const records = sanitized.filter(
      (record): record is ImpressionRecord => record !== null
    );
    const rejectedIds = rawEvents
      .filter((_, index) => sanitized[index] === null)
      .map((raw) => asText(raw.event_id || raw.idempotency_key));

    // Only accept media owned by this tenant; the analytics RPC counts any row
    // in playback_logs, so never trust a client-supplied media_id.
    const mediaIds = Array.from(new Set(records.map((record) => record.media_id)));
    const { data: ownedMedia, error: mediaError } = await supabase
      .from("media_assets")
      .select("id")
      .eq("org_id", orgId)
      .in("id", mediaIds);
    if (mediaError) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "MEDIA_OWNERSHIP_CHECK_FAILED",
            message: mediaError.message || "Could not verify media ownership",
          },
        },
        { status: 500 }
      );
    }

    const owned = new Set((ownedMedia || []).map((row: { id: string }) => row.id));
    const allowed = records.filter((record) => owned.has(record.media_id));
    const crossTenantIds = records
      .filter((record) => !owned.has(record.media_id))
      .map((record) => record.event_id);

    if (allowed.length === 0) {
      return NextResponse.json({
        ok: true,
        received: 0,
        accepted_event_ids: [],
        rejected_event_ids: [...rejectedIds, ...crossTenantIds].filter(Boolean),
      });
    }

    const persisted = await persistPlaybackLogs(supabase, deviceId, allowed);
    if (persisted.error) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "PLAYBACK_LOG_WRITE_FAILED",
            message: persisted.error.message || "Could not persist proof of play",
          },
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      received: persisted.acceptedIds.length,
      accepted_event_ids: persisted.acceptedIds,
      duplicate_event_ids: persisted.duplicateIds,
      rejected_event_ids: [...rejectedIds, ...crossTenantIds].filter(Boolean),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "PROOF_OF_PLAY_FAILED",
          message: error instanceof Error ? error.message : "Malformed proof-of-play payload",
        },
      },
      { status: 400 }
    );
  }
}
