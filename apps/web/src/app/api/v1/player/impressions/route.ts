import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

export const dynamic = "force-dynamic";

type RawImpression = {
  event_id?: unknown;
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

function asNonNegativeInt(value: unknown, fallback = 0): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : fallback;
}

function sanitize(raw: RawImpression, orgId: string, deviceId: string): ImpressionRecord | null {
  const eventId = typeof raw.event_id === "string" ? raw.event_id.trim() : "";
  const mediaId = typeof raw.media_id === "string" ? raw.media_id.trim() : "";
  if (!eventId || !mediaId) return null;

  const startedAt = normalizeTimestamp(raw.started_at);
  const endedAt = normalizeTimestamp(raw.ended_at || raw.started_at);
  const durationMs = asNonNegativeInt(raw.duration_ms);
  const actualMs = Math.min(asNonNegativeInt(raw.actual_play_ms), durationMs || Number.MAX_SAFE_INTEGER);

  return {
    org_id: orgId,
    device_id: deviceId,
    idempotency_key: eventId,
    event_id: eventId,
    media_id: mediaId.slice(0, 200),
    media_title: typeof raw.media_title === "string" ? raw.media_title.slice(0, 300) : "Ad",
    media_type:
      raw.media_type === "video" ||
      raw.media_type === "image" ||
      raw.media_type === "website" ||
      raw.media_type === "url" ||
      raw.media_type === "instagram"
        ? raw.media_type
        : "image",
    started_at: startedAt,
    ended_at: endedAt < startedAt ? startedAt : endedAt,
    duration_ms: durationMs,
    actual_play_ms: actualMs,
    device_online_during_play: raw.device_online_during_play === true,
    total_screen_runtime_ms: asNonNegativeInt(raw.total_screen_runtime_ms),
    play_count: Math.max(1, asNonNegativeInt(raw.play_count, 1)),
    completed: true,
    received_at: new Date().toISOString(),
  };
}

function dedupeById(records: ImpressionRecord[]): ImpressionRecord[] {
  const seen = new Set<string>();
  return records.filter((record) => {
    if (seen.has(record.event_id)) return false;
    seen.add(record.event_id);
    return true;
  });
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * If the DDL migration has not been applied on an environment, keep the proof
 * of play by writing into a JSONB buffer on the device, then hardware_info,
 * then the existing audit event stream. The device keeps retrying only events
 * the server has not acknowledged.
 */
async function persistFallback(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  deviceId: string,
  records: ImpressionRecord[]
): Promise<string> {
  const existing = dedupeById(
    records.map((record) => ({
      ...record,
      event_id: record.event_id,
    }))
  );

  try {
    const { data: deviceRow, error: readError } = await supabase
      .from("devices")
      .select("impressions_buffer")
      .eq("id", deviceId)
      .maybeSingle();
    if (!readError) {
      const current = Array.isArray(deviceRow?.impressions_buffer)
        ? (deviceRow.impressions_buffer as ImpressionRecord[])
        : [];
      const merged = dedupeById([...current, ...existing]).slice(-1000);
      const { error } = await supabase
        .from("devices")
        .update({ impressions_buffer: merged })
        .eq("id", deviceId);
      if (!error) return "devices.impressions_buffer";
    }
  } catch {
    // Column may not exist yet; try hardware_info next.
  }

  try {
    const { data: deviceRow, error: readError } = await supabase
      .from("devices")
      .select("hardware_info")
      .eq("id", deviceId)
      .maybeSingle();
    if (!readError) {
      const hardwareInfo =
        deviceRow?.hardware_info && typeof deviceRow.hardware_info === "object"
          ? { ...(deviceRow.hardware_info as Record<string, unknown>) }
          : {};
      const current = Array.isArray(hardwareInfo.impressions_buffer)
        ? (hardwareInfo.impressions_buffer as ImpressionRecord[])
        : [];
      hardwareInfo.impressions_buffer = dedupeById([...current, ...existing]).slice(-1000);
      const { error } = await supabase
        .from("devices")
        .update({ hardware_info: hardwareInfo })
        .eq("id", deviceId);
      if (!error) return "devices.hardware_info.impressions_buffer";
    }
  } catch {
    // Fall through to audit stream.
  }

  const { error: auditError } = await supabase.from("device_events").upsert(
    existing.map((record) => ({
      org_id: record.org_id,
      device_id: record.device_id,
      idempotency_key: `impression_${record.event_id}`,
      kind: "impression_fallback",
      payload: record as unknown as Record<string, unknown>,
      occurred_at: record.ended_at,
    })),
    { onConflict: "device_id,idempotency_key", ignoreDuplicates: true }
  );
  if (auditError) throw auditError;
  return "device_events.impression_fallback";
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
    const body = (await request.json().catch(() => ({}))) as { events?: unknown };
    const rawEvents = Array.isArray(body.events) ? (body.events as RawImpression[]) : [];
    if (rawEvents.length === 0) {
      return NextResponse.json({
        accepted_event_ids: [],
        duplicate_event_ids: [],
        rejected_event_ids: [],
        received: 0,
      });
    }
    if (rawEvents.length > 100) {
      return NextResponse.json(
        {
          error: {
            code: "BATCH_TOO_LARGE",
            message: "A maximum of 100 impressions per request is allowed.",
          },
        },
        { status: 400 }
      );
    }

    const records = dedupeById(
      rawEvents
        .map((raw) => sanitize(raw, device.org_id, device.id))
        .filter((record): record is ImpressionRecord => record !== null)
    );

    if (records.length === 0) {
      return NextResponse.json({
        accepted_event_ids: [],
        duplicate_event_ids: rawEvents
          .map((event) => (typeof event.event_id === "string" ? event.event_id : ""))
          .filter(Boolean),
        rejected_event_ids: [],
        received: 0,
      });
    }

    // A device may only report impressions for media owned by its own org.
    // Reject unknown/cross-tenant media IDs instead of trusting submitted
    // metadata, and never acknowledge those events as accepted.
    const candidateMediaIds = Array.from(
      new Set(records.map((record) => record.media_id).filter((id) => UUID_PATTERN.test(id)))
    );
    const { data: ownedMedia, error: mediaLookupError } = candidateMediaIds.length
      ? await supabase
          .from("media_assets")
          .select("id")
          .eq("org_id", device.org_id)
          .in("id", candidateMediaIds)
      : { data: [], error: null };

    if (mediaLookupError) {
      console.error("Impression media ownership check failed:", mediaLookupError);
      return NextResponse.json(
        {
          error: {
            code: "MEDIA_OWNERSHIP_CHECK_FAILED",
            message: "Could not verify submitted media ownership.",
          },
        },
        { status: 500 }
      );
    }

    const ownedMediaIds = new Set(
      (ownedMedia || []).map((row: { id: string }) => row.id)
    );
    const allowedRecords = records.filter((record) => ownedMediaIds.has(record.media_id));
    const rejectedEventIds = records
      .filter((record) => !ownedMediaIds.has(record.media_id))
      .map((record) => record.event_id);

    if (allowedRecords.length === 0) {
      return NextResponse.json({
        accepted_event_ids: [],
        duplicate_event_ids: [],
        rejected_event_ids: rejectedEventIds,
        received: 0,
      });
    }

    const { data, error } = await supabase
      .from("playback_logs")
      .upsert(allowedRecords, {
        onConflict: "device_id,idempotency_key",
        ignoreDuplicates: true,
      })
      .select("event_id");

    if (error) {
      const storage = await persistFallback(supabase, device.id, allowedRecords);
      return NextResponse.json({
        accepted_event_ids: allowedRecords.map((record) => record.event_id),
        duplicate_event_ids: [],
        rejected_event_ids: rejectedEventIds,
        received: allowedRecords.length,
        storage,
      });
    }

    const inserted = new Set(
      (data || []).map((row: { event_id?: string }) => row.event_id).filter(Boolean)
    );
    const acceptedEventIds = allowedRecords
      .map((record) => record.event_id)
      .filter((id) => inserted.size === 0 || inserted.has(id));

    return NextResponse.json({
      accepted_event_ids: acceptedEventIds,
      duplicate_event_ids: allowedRecords
        .map((record) => record.event_id)
        .filter((id) => !acceptedEventIds.includes(id)),
      rejected_event_ids: rejectedEventIds,
      received: acceptedEventIds.length,
      storage: "playback_logs",
    });
  } catch (err) {
    console.error("Impression ingest failed:", err);
    return NextResponse.json(
      {
        error: {
          code: "IMPRESSION_INGEST_FAILED",
          message: err instanceof Error ? err.message : "Failed to persist impressions",
        },
      },
      { status: 500 }
    );
  }
}
