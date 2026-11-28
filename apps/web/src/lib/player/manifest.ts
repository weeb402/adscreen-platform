import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStorageProvider } from "@/lib/storage/provider";
import {
  getSyncMetaFromHardwareInfo,
  getTickerFromHardwareInfo,
  type TickerConfig,
} from "@/lib/media/client-ads";

/**
 * Canonical v1.3.3 manifest resolution.
 *
 * Both /api/v1/device/manifest (Android) and /api/v1/player/items +
 * /api/v1/player/sync (web preview) call the SAME Supabase resolver so the
 * /client portal count, the device manifest count and the player items count
 * can never disagree.
 */

export type ManifestItem = {
  id?: string;
  media_id?: string;
  type?: string;
  title?: string;
  storage_path?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  sha256?: string | null;
  duration_ms?: number | null;
  duration_seconds?: number | null;
  fit_mode?: string | null;
  fit?: string | null;
  order_index?: number | null;
  transition?: string | null;
  url?: string | null;
  instagram_url?: string | null;
  state?: string;
};

export type Manifest = {
  device_id?: string;
  org_id?: string;
  campaign_id?: string | null;
  playlist_id?: string | null;
  paused?: boolean;
  orientation?: string;
  is_muted?: boolean;
  muted?: boolean;
  kiosk_desired?: boolean;
  items?: ManifestItem[];
  error?: { code?: string; message?: string };
  status?: string;
  hardware_info?: unknown;
  sync_group_id?: string | null;
  playlist_started_at_ms?: number | null;
  server_now_ms?: number;
};

export type ResolvedManifest = {
  manifest: Manifest;
  syncMeta: { syncGroupId: string | null; playlistStartedAt: string | null };
  ticker: TickerConfig;
};

export function toEpochMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function normalizeOrientation(value?: string | null): "portrait" | "reverse_portrait" | "landscape" {
  if (value === "reverse_portrait" || value === "landscape" || value === "portrait") {
    return value;
  }
  // Legacy "auto" and unknown values are treated as portrait.
  return "portrait";
}

export function normalizeManifest(manifest: Manifest): Manifest {
  const items = Array.isArray(manifest.items) ? manifest.items : [];

  return {
    ...manifest,
    orientation: normalizeOrientation(manifest.orientation),
    is_muted: Boolean(manifest.muted ?? manifest.is_muted),
    muted: Boolean(manifest.muted ?? manifest.is_muted),
    items: items.map((item, index) => {
      const seconds =
        typeof item.duration_seconds === "number" && item.duration_seconds > 0
          ? item.duration_seconds
          : 10;

      const durationMs =
        typeof item.duration_ms === "number" && item.duration_ms > 0
          ? Math.round(item.duration_ms)
          : Math.round(seconds * 1000);

      const fit =
        item.fit_mode === "cover" || item.fit === "cover" ? "cover" : "contain";

      return {
        ...item,
        media_id: item.media_id || item.id || "",
        duration_ms: durationMs,
        duration_seconds: Math.round(durationMs / 1000),
        fit_mode: fit,
        order_index: typeof item.order_index === "number" ? item.order_index : index,
        state: "playing",
      };
    }),
  };
}

/** Loads the canonical resolver result plus the device's sync/ticker metadata. */
export async function resolveManifestForDevice(
  deviceId: string,
  orgId?: string | null
): Promise<ResolvedManifest> {
  const supabase = createAdminClient();
  const { data: rawManifest, error: rpcError } = await supabase.rpc(
    "resolve_device_manifest",
    { p_device_id: deviceId }
  );

  if (rpcError || !rawManifest) {
    throw new Error(rpcError?.message || "Failed to resolve manifest");
  }

  const manifest = normalizeManifest(rawManifest as Manifest);

  let hardwareInfo: unknown = null;
  try {
    let query = supabase
      .from("devices")
      .select("hardware_info, orientation, muted, is_muted")
      .eq("id", deviceId);
    if (orgId) query = query.eq("org_id", orgId);
    const { data: deviceRow } = await query.maybeSingle();
    const settings = deviceRow as {
      hardware_info?: unknown;
      orientation?: string | null;
      muted?: boolean | null;
      is_muted?: boolean | null;
    } | null;
    hardwareInfo = settings?.hardware_info ?? null;

    // Device row is authoritative for remote display settings. The resolver
    // still returns orientation for backwards compatibility.
    if (settings) {
      manifest.orientation = normalizeOrientation(settings.orientation);
      const muted =
        typeof settings.muted === "boolean"
          ? settings.muted
          : typeof settings.is_muted === "boolean"
            ? settings.is_muted
            : false;
      manifest.muted = muted;
      manifest.is_muted = muted;
    }
  } catch {
    // Ticker/sync metadata is optional; the manifest still plays.
  }

  return {
    manifest,
    syncMeta: getSyncMetaFromHardwareInfo(hardwareInfo),
    ticker: getTickerFromHardwareInfo(hardwareInfo),
  };
}

/**
 * Produces a stable ETag. Signed URLs intentionally are NOT part of the hash:
 * a refreshed signed URL on the same media must not hide an updated manifest
 * behind a 304. The raw URL is included only for external assets with no
 * storage_path.
 */
export function buildManifestEtag(
  manifest: Manifest,
  syncMeta: ResolvedManifest["syncMeta"],
  ticker: TickerConfig
): string {
  const stablePayload = {
    device_id: manifest.device_id,
    org_id: manifest.org_id,
    campaign_id: manifest.campaign_id ?? null,
    playlist_id: manifest.playlist_id ?? null,
    playlist_id_count: (manifest.items || []).length,
    paused: Boolean(manifest.paused),
    orientation: manifest.orientation ?? "portrait",
    is_muted: Boolean(manifest.muted ?? manifest.is_muted),
    muted: Boolean(manifest.muted ?? manifest.is_muted),
    kiosk_desired: Boolean(manifest.kiosk_desired),
    sync_group_id: syncMeta.syncGroupId,
    playlist_started_at: syncMeta.playlistStartedAt,
    ticker,
    items: (manifest.items || []).map((item) => ({
      id: item.id,
      media_id: item.media_id,
      type: item.type,
      title: item.title,
      storage_path: item.storage_path,
      mime_type: item.mime_type,
      size_bytes: item.size_bytes,
      sha256: item.sha256,
      duration_ms: item.duration_ms,
      fit_mode: item.fit_mode,
      order_index: item.order_index,
      transition: item.transition,
      url: item.storage_path ? null : item.url ?? null,
      instagram_url: item.instagram_url ?? null,
    })),
  };

  return `"${crypto.createHash("sha1").update(JSON.stringify(stablePayload)).digest("hex")}"`;
}

/**
 * Rewrites storage paths into working download URLs. The Supabase media bucket
 * is private, so players get service-role signed URLs (7 days). Providers with
 * an explicitly configured public base URL may still return a stable URL.
 */
export async function signManifestItems(items: ManifestItem[]): Promise<ManifestItem[]> {
  const storage = getStorageProvider();

  return Promise.all(
    items.map(async (item) => {
      const existingUrl =
        typeof item.url === "string" ? item.url.trim() : "";
      if (existingUrl) {
        return { ...item, url: existingUrl, state: "playing" };
      }

      if (!item.storage_path) {
        // External/website assets keep their own URL.
        return { ...item, state: "playing" };
      }

      const publicUrl = storage.getPublicDownloadUrl(item.storage_path);
      if (publicUrl) {
        return { ...item, url: publicUrl, state: "playing" };
      }

      try {
        const signedUrl = await storage.getSignedDownloadUrl(
          item.storage_path,
          7 * 24 * 3600
        );
        return { ...item, url: signedUrl, state: "playing" };
      } catch (err) {
        console.warn(`Failed to sign manifest media ${item.media_id || item.id}:`, err);
        return { ...item, state: item.state ?? "playing" };
      }
    })
  );
}
