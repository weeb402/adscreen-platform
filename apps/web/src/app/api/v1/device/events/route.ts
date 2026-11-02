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
    const events = Array.isArray(body.events) ? body.events : [];
    const playbackLogs = Array.isArray(body.playback_logs) ? body.playback_logs : [];

    let eventsInserted = 0;
    let logsInserted = 0;

    // 1. Ingest lifecycle & error events (idempotently)
    if (events.length > 0) {
      const recordsToInsert = events.map((ev: {
        idempotency_key?: string;
        kind: string;
        payload?: Record<string, unknown>;
        occurred_at?: string;
      }) => ({
        org_id: device.org_id,
        device_id: device.id,
        idempotency_key: ev.idempotency_key || `ev_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        kind: ev.kind || "unknown",
        payload: ev.payload || {},
        occurred_at: ev.occurred_at || new Date().toISOString(),
      }));

      // Upsert with onConflict ignore
      const { data, error } = await supabase
        .from("device_events")
        .upsert(recordsToInsert, {
          onConflict: "device_id,idempotency_key",
          ignoreDuplicates: true,
        })
        .select("id");

      if (!error && data) {
        eventsInserted = data.length;
      }
    }

    // 2. Ingest playback logs (idempotently)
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
        idempotency_key: log.idempotency_key || `play_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        started_at: log.started_at || new Date().toISOString(),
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

      if (!error && data) {
        logsInserted = data.length;
      }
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
