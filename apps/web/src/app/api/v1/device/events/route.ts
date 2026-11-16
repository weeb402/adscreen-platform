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

  // Android devices may have older builds that queued epoch milliseconds.
  // Normalize anything numeric to an ISO timestamp so Postgres timestamptz
  // inserts never fail.
  const normalizeTimestamp = (value: unknown): string => {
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
  };

  try {
    const body = await request.json();
    const events = Array.isArray(body.events) ? body.events : [];
    const playbackLogs = Array.isArray(body.playback_logs) ? body.playback_logs : [];

    let eventsInserted = 0;
    let logsInserted = 0;

    // 1. Ingest lifecycle & error events (idempotently).
    if (events.length > 0) {
      const recordsToInsert = events.map((ev: {
        idempotency_key?: string;
        kind: string;
        payload?: Record<string, unknown>;
        occurred_at?: string;
      }) => ({
        org_id: device.org_id,
        device_id: device.id,
        idempotency_key:
          ev.idempotency_key ||
          `ev_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        kind: ev.kind || "unknown",
        payload: ev.payload || {},
        occurred_at: normalizeTimestamp(ev.occurred_at),
      }));

      const { data, error } = await supabase
        .from("device_events")
        .upsert(recordsToInsert, {
          onConflict: "device_id,idempotency_key",
          ignoreDuplicates: true,
        })
        .select("id");

      if (error) {
        return NextResponse.json(
          {
            error: {
              code: "EVENT_INSERT_FAILED",
              message: `Device events could not be persisted: ${error.message}`,
            },
          },
          { status: 500 }
        );
      }

      eventsInserted = data?.length || 0;
    }

    // 2. Ingest playback logs (idempotently).
    if (playbackLogs.length > 0) {
      const recordsToInsert = playbackLogs.map((log: {
        idempotency_key?: string;
        media_id: string;
        campaign_id?: string | null;
        playlist_id?: string | null;
        started_at?: string;
        duration_ms?: number;
        completed?: boolean;
      }) => ({
        org_id: device.org_id,
        device_id: device.id,
        media_id: log.media_id,
        campaign_id: log.campaign_id || null,
        playlist_id: log.playlist_id || null,
        idempotency_key:
          log.idempotency_key ||
          `play_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        started_at: normalizeTimestamp(log.started_at),
        duration_ms: Number(log.duration_ms) || 0,
        completed: log.completed !== false,
      }));

      const { data, error } = await supabase
        .from("playback_logs")
        .upsert(recordsToInsert, {
          onConflict: "device_id,idempotency_key",
          ignoreDuplicates: true,
        })
        .select("id");

      if (error) {
        return NextResponse.json(
          {
            error: {
              code: "PLAYBACK_LOG_INSERT_FAILED",
              message: `Playback logs could not be persisted: ${error.message}`,
            },
          },
          { status: 500 }
        );
      }

      logsInserted = data?.length || 0;
    }

    return NextResponse.json({
      success: true,
      events_received: events.length,
      events_inserted: eventsInserted,
      playback_logs_received: playbackLogs.length,
      playback_logs_inserted: logsInserted,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed request";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
