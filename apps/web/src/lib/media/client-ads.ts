import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { broadcastDeviceCommands } from "@/lib/device/broadcast";

/**
 * Per-screen playlist and sync helpers for the Client Portal (v1.2.2).
 *
 * - "Same" mode: selected screens share one ordered playlist and a sync group
 *   (sync_group_id + playlist_started_at) so playback stays time-aligned.
 * - "Different" mode: each screen gets its own ordered playlist with no sync.
 *
 * Sync metadata is stored in devices.hardware_info JSONB for live compatibility
 * (columns may not exist yet) and read by the device manifest endpoint.
 */

export type ClientAdManifestItem = {
  id: string;
  media_id: string;
  type: "image" | "video";
  title: string;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string | null;
  duration_ms: number;
  duration_seconds: number;
  fit_mode: "contain";
  order_index: number;
  transition: "fade";
  url: null;
};

export type ScreenPlaylistSummary = {
  deviceId: string;
  kind: "none" | "synced" | "custom";
  label: string;
  itemCount: number;
  totalSeconds: number;
  mediaTitles: string[];
  syncGroupId: string | null;
  playlistStartedAt: string | null;
};

export type TickerSpeed = "slow" | "normal" | "fast";

export type TickerConfig = {
  enabled: boolean;
  text: string;
  bg_color: string;
  text_color: string;
  speed: TickerSpeed;
};

export const DEFAULT_TICKER_CONFIG: TickerConfig = {
  enabled: false,
  text: "",
  bg_color: "#0F172A",
  text_color: "#FFFFFF",
  speed: "normal",
};

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeTickerColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const v = value.trim();
  if (!HEX_COLOR_RE.test(v)) return fallback;
  if (v.length === 4) {
    const r = v[1];
    const g = v[2];
    const b = v[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return v.toUpperCase();
}

export function normalizeTickerSpeed(value: unknown): TickerSpeed {
  return value === "slow" || value === "fast" || value === "normal" ? value : "normal";
}

export function getTickerFromHardwareInfo(
  hardwareInfo: unknown,
  defaults: TickerConfig = DEFAULT_TICKER_CONFIG
): TickerConfig {
  const hi = (hardwareInfo && typeof hardwareInfo === "object"
    ? (hardwareInfo as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const raw = hi.ticker;
  const t =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : hi;

  const text =
    typeof t.ticker_text === "string"
      ? t.ticker_text.slice(0, 300)
      : typeof t.text === "string"
        ? t.text.slice(0, 300)
        : defaults.text;

  const enabled =
    typeof t.ticker_enabled === "boolean"
      ? t.ticker_enabled
      : typeof t.enabled === "boolean"
        ? t.enabled
        : defaults.enabled;

  return {
    enabled,
    text,
    bg_color: normalizeTickerColor(
      t.ticker_bg_color ?? t.bg_color,
      defaults.bg_color
    ),
    text_color: normalizeTickerColor(
      t.ticker_text_color ?? t.text_color,
      defaults.text_color
    ),
    speed: normalizeTickerSpeed(t.ticker_speed ?? t.speed),
  };
}

export function mergeTickerIntoHardwareInfo(
  hardwareInfo: unknown,
  ticker: TickerConfig
): Record<string, unknown> {
  const hi =
    hardwareInfo && typeof hardwareInfo === "object"
      ? { ...(hardwareInfo as Record<string, unknown>) }
      : {};
  hi.ticker = ticker;
  hi.ticker_enabled = ticker.enabled;
  hi.ticker_text = ticker.text;
  hi.ticker_bg_color = ticker.bg_color;
  hi.ticker_text_color = ticker.text_color;
  hi.ticker_speed = ticker.speed;
  return hi;
}

type MediaRow = {
  id: string;
  type: string;
  title: string;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string | null;
  duration_ms: number | null;
  created_at: string;
};

type PlaylistItemRow = {
  media_id: string;
  position: number;
  duration_seconds: number | null;
  fit: string;
  transition: string;
  media_assets:
    | {
        id: string;
        type: string;
        title: string;
        storage_path: string | null;
        mime_type: string | null;
        size_bytes: number | null;
        sha256: string | null;
        duration_ms: number | null;
      }
    | {
        id: string;
        type: string;
        title: string;
        storage_path: string | null;
        mime_type: string | null;
        size_bytes: number | null;
        sha256: string | null;
        duration_ms: number | null;
      }[]
    | null;
};

function normalizeSeconds(durationMs: number | null, durationSeconds: number | null): number {
  if (typeof durationSeconds === "number" && durationSeconds > 0) {
    return Math.max(1, Math.round(durationSeconds));
  }
  if (typeof durationMs === "number" && durationMs > 0) {
    return Math.max(1, Math.round(durationMs / 1000));
  }
  return 10;
}

function normalizeAsset(
  asset: PlaylistItemRow["media_assets"]
): NonNullable<Exclude<PlaylistItemRow["media_assets"], any[]>> | null {
  if (!asset) return null;
  return Array.isArray(asset) ? asset[0] ?? null : asset;
}

export function buildClientAdManifestItemsFromPlaylist(
  items: PlaylistItemRow[]
): ClientAdManifestItem[] {
  return items
    .map((item) => {
      const asset = normalizeAsset(item.media_assets);
      if (!asset) return null;
      const durationSeconds = normalizeSeconds(asset.duration_ms, item.duration_seconds);
      return {
        id: item.media_id,
        media_id: item.media_id,
        type: asset.type === "video" ? "video" : "image",
        title: asset.title,
        storage_path: asset.storage_path,
        mime_type: asset.mime_type,
        size_bytes: asset.size_bytes,
        sha256: asset.sha256,
        duration_ms: durationSeconds * 1000,
        duration_seconds: durationSeconds,
        fit_mode: "contain" as const,
        order_index: item.position,
        transition: "fade" as const,
        url: null,
      } satisfies ClientAdManifestItem;
    })
    .filter((item): item is ClientAdManifestItem => Boolean(item))
    .sort((a, b) => a.order_index - b.order_index)
    .map((item, index) => ({ ...item, order_index: index }));
}

export function getSyncMetaFromHardwareInfo(
  hardwareInfo: unknown
): { syncGroupId: string | null; playlistStartedAt: string | null } {
  if (!hardwareInfo || typeof hardwareInfo !== "object" || Array.isArray(hardwareInfo)) {
    return { syncGroupId: null, playlistStartedAt: null };
  }
  const info = hardwareInfo as Record<string, unknown>;
  const syncGroupId =
    typeof info.sync_group_id === "string" && info.sync_group_id.trim()
      ? info.sync_group_id.trim()
      : null;
  const playlistStartedAt =
    typeof info.playlist_started_at === "string" && info.playlist_started_at.trim()
      ? info.playlist_started_at.trim()
      : null;
  return { syncGroupId, playlistStartedAt };
}

async function getOrgMediaByIds(
  admin: ReturnType<typeof createAdminClient>,
  orgId: string,
  mediaIds: string[]
): Promise<{ media?: MediaRow[]; error?: string }> {
  if (mediaIds.length === 0) return { media: [] };
  const unique = Array.from(new Set(mediaIds));
  const { data, error } = await admin
    .from("media_assets")
    .select("id, type, title, storage_path, mime_type, size_bytes, sha256, duration_ms, created_at")
    .eq("org_id", orgId)
    .is("deleted_at", null)
    .in("type", ["video", "image"])
    .in("id", unique);
  if (error) return { error: error.message };
  const byId = new Map(((data ?? []) as MediaRow[]).map((m) => [m.id, m]));
  // Preserve requested order; ignore unknown/deleted IDs.
  const ordered = mediaIds.map((id) => byId.get(id)).filter(Boolean) as MediaRow[];
  return { media: ordered };
}

async function getOrCreateNamedPlaylist(
  admin: ReturnType<typeof createAdminClient>,
  orgId: string,
  name: string,
  description: string
): Promise<{ playlistId?: string; error?: string }> {
  const { data: existing, error: existingError } = await admin
    .from("playlists")
    .select("id")
    .eq("org_id", orgId)
    .eq("name", name)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existingError) return { error: existingError.message };
  if (existing?.id) return { playlistId: existing.id };
  const { data: created, error: createError } = await admin
    .from("playlists")
    .insert({ org_id: orgId, name, description })
    .select("id")
    .single();
  if (createError || !created?.id) {
    return { error: createError?.message ?? "Failed to create playlist." };
  }
  return { playlistId: created.id };
}

async function replacePlaylistItems(
  admin: ReturnType<typeof createAdminClient>,
  orgId: string,
  playlistId: string,
  media: MediaRow[]
): Promise<{ error?: string }> {
  const { error: deleteError } = await admin
    .from("playlist_items")
    .delete()
    .eq("playlist_id", playlistId);
  if (deleteError) return { error: deleteError.message };
  if (media.length === 0) return {};
  const rows = media.map((item, index) => ({
    playlist_id: playlistId,
    org_id: orgId,
    media_id: item.id,
    position: index,
    duration_seconds: normalizeSeconds(item.duration_ms, null),
    fit: "contain",
    transition: "fade",
  }));
  const { error: insertError } = await admin.from("playlist_items").insert(rows);
  if (insertError) return { error: insertError.message };
  return {};
}

async function setDeviceSyncMeta(
  admin: ReturnType<typeof createAdminClient>,
  deviceIds: string[],
  syncGroupId: string | null,
  playlistStartedAt: string | null
): Promise<void> {
  if (deviceIds.length === 0) return;
  const { data: devices } = await admin
    .from("devices")
    .select("id, hardware_info")
    .in("id", deviceIds);
  const rows = (devices ?? []) as { id: string; hardware_info: Record<string, unknown> | null }[];
  await Promise.all(
    rows.map(async (d) => {
      const info = {
        ...(d.hardware_info && typeof d.hardware_info === "object" ? d.hardware_info : {}),
      } as Record<string, unknown>;
      if (syncGroupId) info.sync_group_id = syncGroupId;
      else delete info.sync_group_id;
      if (playlistStartedAt) info.playlist_started_at = playlistStartedAt;
      else delete info.playlist_started_at;
      await admin.from("devices").update({ hardware_info: info }).eq("id", d.id);
    })
  );
}

export async function applySameContentToScreens(
  orgId: string,
  screenIds: string[],
  mediaIds: string[]
): Promise<{
  ok: boolean;
  error?: string;
  playlistId?: string;
  itemCount?: number;
  syncGroupId?: string;
  playlistStartedAt?: string;
}> {
  if (screenIds.length === 0) return { ok: false, error: "Select at least one screen." };
  const admin = createAdminClient();
  const { media, error: mediaError } = await getOrgMediaByIds(admin, orgId, mediaIds);
  if (mediaError) return { ok: false, error: mediaError };
  if (!media || media.length === 0) return { ok: false, error: "Select at least one ad to play." };

  // Defense in depth: never write playlists or sync metadata onto a device
  // that belongs to another organization.
  const { data: deviceRows } = await admin
    .from("devices")
    .select("id")
    .eq("org_id", orgId)
    .in("id", Array.from(new Set(screenIds)));
  const targetIds = (deviceRows ?? []).map((row) => row.id as string);
  if (targetIds.length === 0) {
    return { ok: false, error: "No valid screens found for your account." };
  }

  const syncGroupId = randomUUID();
  const playlistStartedAt = new Date().toISOString();
  const playlistName = `Synced Ads ${syncGroupId.slice(0, 8)}`;
  const { playlistId, error: plErr } = await getOrCreateNamedPlaylist(
    admin,
    orgId,
    playlistName,
    "Synced per-screen playlist created by Client Portal (same content)."
  );
  if (!playlistId) return { ok: false, error: plErr ?? "Failed to create playlist." };

  const repl = await replacePlaylistItems(admin, orgId, playlistId, media);
  if (repl.error) return { ok: false, error: repl.error };

  const fallbackRows = targetIds.map((deviceId) => ({ device_id: deviceId, playlist_id: playlistId }));
  const { error: fallbackError } = await admin
    .from("device_fallback_playlists")
    .upsert(fallbackRows, { onConflict: "device_id" });
  if (fallbackError) return { ok: false, error: fallbackError.message };

  await setDeviceSyncMeta(admin, targetIds, syncGroupId, playlistStartedAt);

  // The assignment is only useful if the screens actually start playing it.
  // Update their persisted state here so every caller (portal action, API
  // route, automation) produces the same immediate "playing" manifest.
  await admin
    .from("devices")
    .update({ kiosk_active: true, kiosk_desired: true, paused: false })
    .eq("org_id", orgId)
    .in("id", targetIds);

  return { ok: true, playlistId, itemCount: media.length, syncGroupId, playlistStartedAt };
}

export async function applyDifferentContentToScreens(
  orgId: string,
  assignments: Record<string, string[]>
): Promise<{ ok: boolean; error?: string; updated?: number }> {
  const admin = createAdminClient();
  const entries = Object.entries(assignments).filter(([, ids]) => ids.length > 0);
  if (entries.length === 0) return { ok: false, error: "Assign at least one ad to a screen." };

  const { data: deviceRows } = await admin
    .from("devices")
    .select("id")
    .eq("org_id", orgId)
    .in("id", entries.map(([deviceId]) => deviceId));
  const validDeviceIds = new Set((deviceRows ?? []).map((row) => row.id as string));

  let updated = 0;
  for (const [deviceId, mediaIds] of entries) {
    if (!validDeviceIds.has(deviceId)) continue;
    const { media, error: mediaError } = await getOrgMediaByIds(admin, orgId, mediaIds);
    if (mediaError) return { ok: false, error: mediaError };
    if (!media || media.length === 0) continue;

    const playlistName = `Screen Ads ${deviceId.slice(0, 8)}`;
    const { playlistId, error: plErr } = await getOrCreateNamedPlaylist(
      admin,
      orgId,
      playlistName,
      `Per-screen playlist for device ${deviceId}.`
    );
    if (!playlistId) return { ok: false, error: plErr ?? "Failed to create screen playlist." };

    const repl = await replacePlaylistItems(admin, orgId, playlistId, media);
    if (repl.error) return { ok: false, error: repl.error };

    const { error: fallbackError } = await admin
      .from("device_fallback_playlists")
      .upsert({ device_id: deviceId, playlist_id: playlistId }, { onConflict: "device_id" });
    if (fallbackError) return { ok: false, error: fallbackError.message };

    await setDeviceSyncMeta(admin, [deviceId], null, null);
    await admin
      .from("devices")
      .update({ kiosk_active: true, kiosk_desired: true, paused: false })
      .eq("org_id", orgId)
      .eq("id", deviceId);
    updated++;
  }

  if (updated === 0) {
    return { ok: false, error: "No valid screens found for your account." };
  }

  return { ok: true, updated };
}

/**
 * Queues an immediate play + sync_now command for assigned screens and wakes
 * them over Supabase Realtime. Both the portal server action and
 * /api/client/ads/assign use this so assignment and playback stay in lockstep.
 */
export async function activateAssignedScreens(
  orgId: string,
  userId: string | null,
  deviceIds: string[],
  triggeredBy = "client_assign"
): Promise<{ ok: boolean; error?: string }> {
  const targets = Array.from(new Set((deviceIds || []).filter(Boolean)));
  if (targets.length === 0) return { ok: false, error: "No screens to activate." };

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const commands: Array<Record<string, unknown>> = [];

  for (const id of targets) {
    commands.push({
      org_id: orgId,
      device_id: id,
      type: "play",
      payload: { triggeredBy, startedAt: nowIso },
      status: "pending",
      ...(userId ? { created_by: userId } : {}),
    });
    commands.push({
      org_id: orgId,
      device_id: id,
      type: "sync_now",
      payload: { triggeredBy },
      status: "pending",
      ...(userId ? { created_by: userId } : {}),
    });
  }

  const [deviceResult, commandResult] = await Promise.all([
    admin
      .from("devices")
      .update({ kiosk_active: true, kiosk_desired: true, paused: false })
      .eq("org_id", orgId)
      .in("id", targets),
    admin.from("device_commands").insert(commands),
  ]);

  if (deviceResult.error) return { ok: false, error: deviceResult.error.message };
  if (commandResult.error) return { ok: false, error: commandResult.error.message };

  await broadcastDeviceCommands(targets, "play");
  return { ok: true };
}

export async function getScreenPlaylistSummaries(
  orgId: string,
  deviceIds: string[]
): Promise<Record<string, ScreenPlaylistSummary>> {
  const admin = createAdminClient();
  if (deviceIds.length === 0) return {};

  const { data: devices } = await admin
    .from("devices")
    .select("id, hardware_info")
    .eq("org_id", orgId)
    .in("id", deviceIds);
  const deviceRows = (devices ?? []) as { id: string; hardware_info: unknown }[];
  const syncByDevice = new Map(deviceRows.map((d) => [d.id, getSyncMetaFromHardwareInfo(d.hardware_info)]));

  const { data: fallbacks } = await admin
    .from("device_fallback_playlists")
    .select("device_id, playlist_id")
    .in("device_id", deviceIds);
  const fbRows = (fallbacks ?? []) as { device_id: string; playlist_id: string }[];
  const playlistByDevice = new Map(fbRows.map((f) => [f.device_id, f.playlist_id]));
  const playlistIds = Array.from(new Set(fbRows.map((f) => f.playlist_id)));

  const itemsByPlaylist = new Map<string, { count: number; totalSeconds: number; titles: string[] }>();
  if (playlistIds.length > 0) {
    const { data: items } = await admin
      .from("playlist_items")
      .select("playlist_id, position, duration_seconds, media_assets(title, duration_ms, deleted_at)")
      .in("playlist_id", playlistIds)
      .order("position", { ascending: true });
    for (const row of (items ?? []) as any[]) {
      const pid = row.playlist_id as string;
      const asset = normalizeAsset(row.media_assets as PlaylistItemRow["media_assets"]);
      const deletedAt =
        asset && typeof asset === "object" && "deleted_at" in asset
          ? (asset as { deleted_at?: string | null }).deleted_at
          : null;
      // Stay in lockstep with resolve_device_manifest(), which filters deleted assets.
      if (!asset || deletedAt) continue;
      const secs = normalizeSeconds(asset.duration_ms ?? null, row.duration_seconds ?? null);
      const title = asset.title ?? "Ad";
      const entry = itemsByPlaylist.get(pid) ?? { count: 0, totalSeconds: 0, titles: [] };
      entry.count += 1;
      entry.totalSeconds += secs;
      if (entry.titles.length < 3) entry.titles.push(title);
      itemsByPlaylist.set(pid, entry);
    }
  }

  const out: Record<string, ScreenPlaylistSummary> = {};
  for (const deviceId of deviceIds) {
    const sync = syncByDevice.get(deviceId) ?? { syncGroupId: null, playlistStartedAt: null };
    const pid = playlistByDevice.get(deviceId);
    const info = pid ? itemsByPlaylist.get(pid) : undefined;
    if (!pid || !info || info.count === 0) {
      out[deviceId] = {
        deviceId,
        kind: "none",
        label: "No ads assigned",
        itemCount: 0,
        totalSeconds: 0,
        mediaTitles: [],
        syncGroupId: sync.syncGroupId,
        playlistStartedAt: sync.playlistStartedAt,
      };
      continue;
    }
    const kind: ScreenPlaylistSummary["kind"] = sync.syncGroupId ? "synced" : "custom";
    const short = info.titles.join(", ");
    const label =
      kind === "synced"
        ? `Synced Group • ${info.count} ad${info.count === 1 ? "" : "s"} (${info.totalSeconds}s loop)`
        : info.count === 1
        ? `Custom • ${short} (${info.totalSeconds}s)`
        : `Custom • ${info.count} ads (${info.totalSeconds}s loop)`;
    out[deviceId] = {
      deviceId,
      kind,
      label,
      itemCount: info.count,
      totalSeconds: info.totalSeconds,
      mediaTitles: info.titles,
      syncGroupId: sync.syncGroupId,
      playlistStartedAt: sync.playlistStartedAt,
    };
  }
  return out;
}

// Legacy org-wide sync removed in v1.2.2.
export async function syncClientAdPlaylist(): Promise<never> {
  throw new Error("syncClientAdPlaylist removed in v1.2.2; use per-screen assignment APIs.");
}
