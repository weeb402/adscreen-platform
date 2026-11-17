import { createAdminClient } from "@/lib/supabase/admin";

export type AnalyticsRange = "today" | "7d" | "30d";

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

export type PerScreenRow = {
  deviceId: string;
  deviceName: string;
  playCount: number;
  totalPlayMs: number;
  screenRuntimeMs: number;
  lastPlayedAt: string | null;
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

function asRows(value: unknown): AnalyticsRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => row !== null && typeof row === "object")
    .map((row) => ({
      event_id: typeof row.event_id === "string" ? row.event_id : null,
      device_id: typeof row.device_id === "string" ? row.device_id : "",
      media_id: typeof row.media_id === "string" ? row.media_id : "unknown",
      media_title: typeof row.media_title === "string" ? row.media_title : null,
      media_type: typeof row.media_type === "string" ? row.media_type : null,
      started_at:
        typeof row.started_at === "string" ? row.started_at : new Date().toISOString(),
      ended_at: typeof row.ended_at === "string" ? row.ended_at : null,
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

async function loadFallbackRows(
  supabase: ReturnType<typeof createAdminClient>,
  orgId: string | null,
  deviceId: string | null,
  fromIso: string
): Promise<AnalyticsRow[]> {
  let query = supabase.from("devices").select("id, hardware_info").limit(1000);
  if (orgId) query = query.eq("org_id", orgId);
  if (deviceId) query = query.eq("id", deviceId);

  const { data: devices, error } = await query;
  if (error || !devices) return [];

  const rows: AnalyticsRow[] = [];
  for (const device of devices as Array<{ id: string; hardware_info?: unknown }>) {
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
  return dedupeRows(rows);
}

export async function getProofOfPlayAnalytics(input: {
  orgId: string | null;
  deviceId?: string | null;
  range: AnalyticsRange;
}): Promise<ProofOfPlayResult> {
  const from = rangeStart(input.range);
  const fromIso = from.toISOString();
  const supabase = createAdminClient();

  let query = supabase
    .from("playback_logs")
    .select(
      "event_id, device_id, media_id, media_title, media_type, started_at, ended_at, duration_ms, actual_play_ms, total_screen_runtime_ms, play_count"
    )
    .gte("started_at", fromIso)
    .order("started_at", { ascending: false })
    .limit(10_000);
  if (input.orgId) query = query.eq("org_id", input.orgId);
  if (input.deviceId) query = query.eq("device_id", input.deviceId);

  const { data, error } = await query;
  let rows: AnalyticsRow[];
  let source: ProofOfPlayResult["source"];

  if (!error) {
    rows = dedupeRows(asRows(data));
    source = "playback_logs";
  } else {
    rows = await loadFallbackRows(supabase, input.orgId, input.deviceId || null, fromIso);
    source = "fallback";
  }

  let deviceQuery = supabase.from("devices").select("id, name").limit(1000);
  if (input.orgId) deviceQuery = deviceQuery.eq("org_id", input.orgId);
  const { data: deviceRows } = await deviceQuery;
  const deviceNames = new Map<string, string>();
  for (const row of (deviceRows || []) as Array<{ id: string; name?: string }>) {
    deviceNames.set(row.id, row.name || "Unnamed screen");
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

    const screen = perScreenMap.get(row.device_id) || {
      deviceId: row.device_id,
      deviceName: deviceNames.get(row.device_id) || "Unnamed screen",
      playCount: 0,
      totalPlayMs: 0,
      screenRuntimeMs: 0,
      lastPlayedAt: null,
    };
    screen.playCount += 1;
    screen.totalPlayMs += numeric(row.actual_play_ms);
    screen.screenRuntimeMs = Math.max(screen.screenRuntimeMs, numeric(row.total_screen_runtime_ms));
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
    (a, b) => b.totalPlayMs - a.totalPlayMs
  );

  const exactRuntimeMs = perAd.reduce((sum, ad) => sum + ad.totalPlayMs, 0);
  const scheduledRuntimeMs = perAd.reduce((sum, ad) => sum + ad.totalDurationMs, 0);
  const screenRuntimeMs = perScreen.reduce((sum, screen) => sum + screen.screenRuntimeMs, 0);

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
      screenRuntimeMs,
      screenRuntimeLabel: formatRuntime(screenRuntimeMs),
    },
    perAd,
    perScreen,
  };
}

export function proofOfPlayCsv(result: ProofOfPlayResult): string {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const lines: string[] = [
    ["Section", "ID", "Name", "Type", "Verified Plays", "Scheduled ms", "Exact Runtime ms", "Runtime"]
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
      ]
        .map(escape)
        .join(",")
    );
  }

  lines.push(
    ["Totals", "", result.range, "", result.totals.verifiedPlays, result.totals.scheduledRuntimeMs, result.totals.exactRuntimeMs, result.totals.exactRuntimeLabel]
      .map(escape)
      .join(",")
  );

  return lines.join("\n");
}
