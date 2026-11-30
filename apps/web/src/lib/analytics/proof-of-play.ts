import { createAdminClient } from "@/lib/supabase/admin";
import { ENROLLED_DEVICE_STATUSES } from "@/lib/device/status";

export type AnalyticsRange = "today" | "7d" | "30d";

const PAGE_SIZE = 1000;

type AnalyticsRow = {
  event_id?: string | null;
  device_id: string;
  media_id: string;
  media_title?: string | null;
  media_type?: string | null;
  started_at: string;
  ended_at?: string | null;
  duration_ms?: number | null;
  actual_play_ms?: number | null;
  total_screen_runtime_ms?: number | null;
  play_count?: number | null;
};

export type ProofOfPlayTotals = {
  verifiedPlays: number;
  exactRuntimeMs: number;
  exactRuntimeLabel: string;
  scheduledRuntimeMs: number;
  screenRuntimeMs: number;
  screenRuntimeLabel: string;
};

export type PerAdRow = {
  mediaId: string;
  mediaTitle: string;
  mediaType: string;
  playCount: number;
  totalDurationMs: number;
  totalPlayMs: number;
  averagePlayMs: number;
};

export type SessionHistoryRow = {
  startedAt: string;
  endedAt: string | null;
  status: "online" | "offline";
  durationSeconds: number;
};

export type ScreenSessionInfo = {
  status: "online" | "offline";
  onSince: string | null;
  offSince: string | null;
  lastPingAt: string | null;
  uptimeMs: number;
  sessions: SessionHistoryRow[];
};

export type PerScreenRow = {
  deviceId: string;
  deviceName: string;
  playCount: number;
  totalPlayMs: number;
  screenRuntimeMs: number;
  lastPlayedAt: string | null;
  status: "online" | "offline";
  onSince: string | null;
  offSince: string | null;
  sessionHistory: SessionHistoryRow[];
};

export type ProofOfPlayResult = {
  range: AnalyticsRange;
  from: string;
  generatedAt: string;
  source: "playback_logs" | "fallback";
  totals: ProofOfPlayTotals;
  perAd: PerAdRow[];
  perScreen: PerScreenRow[];
};

export function normalizeRange(value: string | null | undefined): AnalyticsRange {
  return value === "7d" || value === "30d" ? value : "today";
}

export function rangeStart(range: AnalyticsRange): Date {
  const now = new Date();
  if (range === "today") {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  const days = range === "7d" ? 7 : 30;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export function formatRuntime(ms: number): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (totalMinutes > 0) return `${minutes}m`;
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${seconds}s`;
}

function numeric(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function asRows(value: unknown): AnalyticsRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => row !== null && typeof row === "object")
    .map((row) => ({
      event_id: text(row.event_id),
      device_id: typeof row.device_id === "string" ? row.device_id : "",
      media_id: typeof row.media_id === "string" ? row.media_id : "unknown",
      media_title: text(row.media_title),
      media_type: text(row.media_type),
      started_at:
        typeof row.started_at === "string" ? row.started_at : new Date().toISOString(),
      ended_at: text(row.ended_at),
      duration_ms: numeric(row.duration_ms),
      actual_play_ms: numeric(row.actual_play_ms),
      total_screen_runtime_ms: numeric(row.total_screen_runtime_ms),
      play_count: numeric(row.play_count) || 1,
    }))
    .filter((row) => row.device_id && row.media_id);
}

function dedupeRows(rows: AnalyticsRow[]): AnalyticsRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (!row.event_id) return true;
    if (seen.has(row.event_id)) return false;
    seen.add(row.event_id);
    return true;
  });
}

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * PostgREST silently truncates unpaginated responses at 1000 rows. Every row
 * read in this module is fetched in explicit 1000-row ranges so counts and
 * runtimes are exact even for high-volume screens.
 */
async function loadPlaybackRowsPaginated(
  supabase: AdminClient,
  input: { orgId: string | null; deviceId: string | null; fromIso: string }
): Promise<AnalyticsRow[]> {
  const rows: AnalyticsRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase
      .from("playback_logs")
      .select(
        "event_id, device_id, media_id, media_title, media_type, started_at, ended_at, duration_ms, actual_play_ms, total_screen_runtime_ms, play_count"
      )
      .gte("started_at", input.fromIso)
      .order("started_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (input.orgId) query = query.eq("org_id", input.orgId);
    if (input.deviceId) query = query.eq("device_id", input.deviceId);

    const { data, error } = await query;
    if (error) return dedupeRows(rows);
    const batch = asRows(data);
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return dedupeRows(rows);
}

async function loadDeviceNamesPaginated(
  supabase: AdminClient,
  orgId: string | null
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase
      .from("devices")
      .select("id, name")
      .in("status", [...ENROLLED_DEVICE_STATUSES])
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (orgId) query = query.eq("org_id", orgId);
    const { data, error } = await query;
    if (error) break;
    const batch = (data ?? []) as Array<{ id: string; name?: string }>;
    for (const row of batch) names.set(row.id, row.name || "Unnamed screen");
    if (batch.length < PAGE_SIZE) break;
  }
  return names;
}

async function loadFallbackRows(
  supabase: AdminClient,
  orgId: string | null,
  deviceId: string | null,
  fromIso: string
): Promise<AnalyticsRow[]> {
  const rows: AnalyticsRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase
      .from("devices")
      .select("id, hardware_info")
      .in("status", [...ENROLLED_DEVICE_STATUSES])
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (orgId) query = query.eq("org_id", orgId);
    if (deviceId) query = query.eq("id", deviceId);
    const { data, error } = await query;
    if (error || !data) break;

    const batch = data as Array<{ id: string; hardware_info?: unknown }>;
    for (const device of batch) {
      const hardwareInfo =
        device.hardware_info && typeof device.hardware_info === "object"
          ? (device.hardware_info as Record<string, unknown>)
          : {};
      const buffered = asRows(hardwareInfo.impressions_buffer);
      for (const row of buffered) {
        if (Date.parse(row.started_at) >= Date.parse(fromIso)) {
          rows.push({ ...row, device_id: row.device_id || device.id });
        }
      }
    }
    if (batch.length < PAGE_SIZE) break;
  }
  return dedupeRows(rows);
}

type AggregatedAd = {
  media_id: string;
  media_title: string | null;
  media_type: string | null;
  play_count: number;
  total_duration_ms: number;
  total_play_ms: number;
};

type AggregatedDevice = {
  device_id: string;
  play_count: number;
  total_play_ms: number;
  last_played_at: string | null;
};

type AggregateRpcResult = {
  verified_plays?: number;
  scheduled_runtime_ms?: number;
  exact_runtime_ms?: number;
  per_ad?: AggregatedAd[];
  per_device?: AggregatedDevice[];
};

function emptySession(deviceId: string): ScreenSessionInfo {
  return {
    status: "offline",
    onSince: null,
    offSince: null,
    lastPingAt: null,
    uptimeMs: 0,
    sessions: [],
  };
}

function parseSessionHistory(value: unknown): SessionHistoryRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => row !== null && typeof row === "object")
    .map((row): SessionHistoryRow => ({
      startedAt: typeof row.started_at === "string" ? row.started_at : "",
      endedAt: typeof row.ended_at === "string" ? row.ended_at : null,
      status: row.status === "online" ? "online" : "offline",
      durationSeconds: numeric(row.duration_seconds),
    }))
    .filter((row) => row.startedAt);
}

async function loadSessionSummary(
  supabase: AdminClient,
  input: { orgId: string | null; deviceId: string | null; fromIso: string }
): Promise<{ map: Map<string, ScreenSessionInfo>; totalUptimeMs: number }> {
  const map = new Map<string, ScreenSessionInfo>();
  let totalUptimeMs = 0;
  try {
    const { data, error } = await supabase.rpc("device_session_summary", {
      p_from: input.fromIso,
      p_to: new Date().toISOString(),
      p_org: input.orgId,
      p_device: input.deviceId,
    });
    if (error || !Array.isArray(data)) return { map, totalUptimeMs };
    for (const raw of data as Array<Record<string, unknown>>) {
      const deviceId = typeof raw.device_id === "string" ? raw.device_id : "";
      if (!deviceId) continue;
      const uptimeMs = numeric(raw.uptime_ms);
      totalUptimeMs += uptimeMs;
      map.set(deviceId, {
        status: raw.status === "online" ? "online" : "offline",
        onSince: text(raw.on_since),
        offSince: text(raw.off_since),
        lastPingAt: text(raw.last_ping_at),
        uptimeMs,
        sessions: parseSessionHistory(raw.sessions),
      });
    }
  } catch {
    // Session tracking is additive; analytics still works on older schemas.
  }
  return { map, totalUptimeMs };
}

export async function getProofOfPlayAnalytics(input: {
  orgId: string | null;
  deviceId?: string | null;
  range: AnalyticsRange;
}): Promise<ProofOfPlayResult> {
  const from = rangeStart(input.range);
  const fromIso = from.toISOString();
  const supabase = createAdminClient();
  const deviceId = input.deviceId || null;

  const [deviceNames, sessions, aggregate] = await Promise.all([
    loadDeviceNamesPaginated(supabase, input.orgId),
    loadSessionSummary(supabase, { orgId: input.orgId, deviceId, fromIso }),
    (async (): Promise<AggregateRpcResult | null> => {
      try {
        const { data, error } = await supabase.rpc("proof_of_play_aggregate", {
          p_from: fromIso,
          p_org: input.orgId,
          p_device: deviceId,
        });
        if (error || !data || typeof data !== "object") return null;
        return data as AggregateRpcResult;
      } catch {
        return null;
      }
    })(),
  ]);

  let source: ProofOfPlayResult["source"] = "playback_logs";
  let rows: AnalyticsRow[] = [];

  if (aggregate) {
    // The SQL RPC already did COUNT/SUM with no row cap. Build the response
    // directly so no raw-row limit can truncate the numbers again.
    const sessionFor = (id: string) => sessions.map.get(id) || emptySession(id);
    const perAd: PerAdRow[] = (aggregate.per_ad ?? []).map((ad) => ({
      mediaId: ad.media_id,
      mediaTitle: ad.media_title || "Ad",
      mediaType: ad.media_type || "image",
      playCount: numeric(ad.play_count),
      totalDurationMs: numeric(ad.total_duration_ms),
      totalPlayMs: numeric(ad.total_play_ms),
      averagePlayMs: 0,
    }));
    for (const ad of perAd) {
      ad.averagePlayMs = ad.playCount > 0 ? Math.round(ad.totalPlayMs / ad.playCount) : 0;
    }
    perAd.sort((a, b) => b.playCount - a.playCount || b.totalPlayMs - a.totalPlayMs);

    const perScreen: PerScreenRow[] = (aggregate.per_device ?? []).map((device) => {
      const session = sessionFor(device.device_id);
      return {
        deviceId: device.device_id,
        deviceName: deviceNames.get(device.device_id) || "Unnamed screen",
        playCount: numeric(device.play_count),
        totalPlayMs: numeric(device.total_play_ms),
        screenRuntimeMs: session.uptimeMs,
        lastPlayedAt: text(device.last_played_at),
        status: session.status,
        onSince: session.onSince,
        offSince: session.offSince,
        sessionHistory: session.sessions,
      };
    });
    perScreen.sort((a, b) => b.totalPlayMs - a.totalPlayMs || b.playCount - a.playCount);

    const exactRuntimeMs = perAd.reduce((sum, ad) => sum + ad.totalPlayMs, 0);
    const scheduledRuntimeMs = perAd.reduce((sum, ad) => sum + ad.totalDurationMs, 0);
    const verifiedPlays = numeric(aggregate.verified_plays) ||
      perAd.reduce((sum, ad) => sum + ad.playCount, 0);

    return {
      range: input.range,
      from: fromIso,
      generatedAt: new Date().toISOString(),
      source,
      totals: {
        verifiedPlays,
        exactRuntimeMs,
        exactRuntimeLabel: formatRuntime(exactRuntimeMs),
        scheduledRuntimeMs,
        screenRuntimeMs: sessions.totalUptimeMs,
        screenRuntimeLabel: formatRuntime(sessions.totalUptimeMs),
      },
      perAd,
      perScreen,
    };
  }

  // RPC unavailable (older environment): read every page explicitly, then
  // aggregate in memory. Never issue a single unbounded/limited query here.
  source = "fallback";
  rows = await loadPlaybackRowsPaginated(supabase, { orgId: input.orgId, deviceId, fromIso });
  if (rows.length === 0) {
    rows = await loadFallbackRows(supabase, input.orgId, deviceId, fromIso);
  }

  const perAdMap = new Map<string, PerAdRow>();
  const perScreenMap = new Map<string, PerScreenRow>();

  for (const row of rows) {
    const ad = perAdMap.get(row.media_id) || {
      mediaId: row.media_id,
      mediaTitle: row.media_title || "Ad",
      mediaType: row.media_type || "image",
      playCount: 0,
      totalDurationMs: 0,
      totalPlayMs: 0,
      averagePlayMs: 0,
    };
    ad.playCount += 1;
    ad.totalDurationMs += numeric(row.duration_ms);
    ad.totalPlayMs += numeric(row.actual_play_ms);
    perAdMap.set(row.media_id, ad);

    const session = sessions.map.get(row.device_id) || emptySession(row.device_id);
    const screen = perScreenMap.get(row.device_id) || {
      deviceId: row.device_id,
      deviceName: deviceNames.get(row.device_id) || "Unnamed screen",
      playCount: 0,
      totalPlayMs: 0,
      screenRuntimeMs: session.uptimeMs,
      lastPlayedAt: null,
      status: session.status,
      onSince: session.onSince,
      offSince: session.offSince,
      sessionHistory: session.sessions,
    };
    screen.playCount += 1;
    screen.totalPlayMs += numeric(row.actual_play_ms);
    if (!screen.lastPlayedAt || row.started_at > screen.lastPlayedAt) {
      screen.lastPlayedAt = row.started_at;
    }
    perScreenMap.set(row.device_id, screen);
  }

  const perAd = Array.from(perAdMap.values())
    .map((ad) => ({
      ...ad,
      averagePlayMs: ad.playCount > 0 ? Math.round(ad.totalPlayMs / ad.playCount) : 0,
    }))
    .sort((a, b) => b.playCount - a.playCount || b.totalPlayMs - a.totalPlayMs);

  const perScreen = Array.from(perScreenMap.values()).sort(
    (a, b) => b.totalPlayMs - a.totalPlayMs || b.playCount - a.playCount
  );

  const exactRuntimeMs = perAd.reduce((sum, ad) => sum + ad.totalPlayMs, 0);
  const scheduledRuntimeMs = perAd.reduce((sum, ad) => sum + ad.totalDurationMs, 0);

  return {
    range: input.range,
    from: fromIso,
    generatedAt: new Date().toISOString(),
    source,
    totals: {
      verifiedPlays: rows.length,
      exactRuntimeMs,
      exactRuntimeLabel: formatRuntime(exactRuntimeMs),
      scheduledRuntimeMs,
      screenRuntimeMs: sessions.totalUptimeMs,
      screenRuntimeLabel: formatRuntime(sessions.totalUptimeMs),
    },
    perAd,
    perScreen,
  };
}

export function proofOfPlayCsv(result: ProofOfPlayResult): string {
  const escape = (value: string | number | null) =>
    `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines: string[] = [
    [
      "Section",
      "ID",
      "Name",
      "Type",
      "Verified Plays",
      "Scheduled ms",
      "Exact Runtime ms",
      "Runtime",
      "Status",
      "ON Since",
      "OFF Since",
      "Session Count",
    ]
      .map(escape)
      .join(","),
  ];

  for (const ad of result.perAd) {
    lines.push(
      [
        "Per Ad",
        ad.mediaId,
        ad.mediaTitle,
        ad.mediaType,
        ad.playCount,
        ad.totalDurationMs,
        ad.totalPlayMs,
        formatRuntime(ad.totalPlayMs),
        "",
        "",
        "",
        "",
      ]
        .map(escape)
        .join(",")
    );
  }

  for (const screen of result.perScreen) {
    lines.push(
      [
        "Per Screen",
        screen.deviceId,
        screen.deviceName,
        "screen",
        screen.playCount,
        "",
        screen.totalPlayMs,
        formatRuntime(screen.totalPlayMs),
        screen.status.toUpperCase(),
        screen.onSince || "",
        screen.offSince || "",
        screen.sessionHistory.length,
      ]
        .map(escape)
        .join(",")
    );
  }

  lines.push(
    [
      "Totals",
      "",
      result.range,
      "",
      result.totals.verifiedPlays,
      result.totals.scheduledRuntimeMs,
      result.totals.exactRuntimeMs,
      result.totals.exactRuntimeLabel,
      "",
      "",
      "",
      "",
    ]
      .map(escape)
      .join(",")
  );

  return lines.join("\n");
}
