import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { isEnrolledDeviceStatus } from "@/lib/device/status";
import {
  buildManifestEtag,
  normalizeOrientation,
  resolveManifestForDevice,
  toEpochMs,
  type Manifest,
  type ManifestItem,
} from "@/lib/player/manifest";
import {
  getSyncMetaFromHardwareInfo,
  getTickerFromHardwareInfo,
} from "@/lib/media/client-ads";
import { getStorageProvider } from "@/lib/storage/provider";
import { resolveDeviceMuted } from "@/lib/device/settings";

export const dynamic = "force-dynamic";

type PlaylistItemRow = {
  id: string;
  media_id: string;
  position: number;
  duration_seconds: number | null;
  fit: string | null;
  transition: string | null;
  media_assets:
    | {
        id: string;
        type: string | null;
        title: string | null;
        storage_path: string | null;
        mime_type: string | null;
        size_bytes: number | null;
        sha256: string | null;
        duration_ms: number | null;
        url: string | null;
        instagram_url: string | null;
        deleted_at: string | null;
      }
    | {
        id: string;
        type: string | null;
        title: string | null;
        storage_path: string | null;
        mime_type: string | null;
        size_bytes: number | null;
        sha256: string | null;
        duration_ms: number | null;
        url: string | null;
        instagram_url: string | null;
        deleted_at: string | null;
      }[]
    | null;
};

function normalizeAsset(
  asset: PlaylistItemRow["media_assets"]
): Exclude<PlaylistItemRow["media_assets"], any[] | null> | null {
  if (!asset) return null;
  return Array.isArray(asset) ? asset[0] ?? null : asset;
}

function buildProxyMediaUrl(
  baseUrl: string,
  assetId: string,
  deviceId: string,
  deviceSecret: string
): string {
  const params = new URLSearchParams({
    device_id: deviceId,
    token: deviceSecret,
  });
  return `${baseUrl}/api/v1/device/media/${encodeURIComponent(assetId)}?${params.toString()}`;
}

async function buildDownloadUrl(input: {
  storagePath: string | null | undefined;
  existingUrl: string | null | undefined;
  mediaId: string | null | undefined;
  deviceId: string;
  deviceSecret: string;
  baseUrl: string;
}): Promise<string | null> {
  const currentUrl =
    typeof input.existingUrl === "string" ? input.existingUrl.trim() : "";
  const storagePath =
    typeof input.storagePath === "string" ? input.storagePath.trim() : "";
  const mediaId = typeof input.mediaId === "string" ? input.mediaId.trim() : "";

  // Prefer same-origin proxy for storage-backed assets so Android 7.0/7.1
  // devices do not need to handshake directly with *.supabase.co.
  if (storagePath && mediaId) {
    return buildProxyMediaUrl(
      input.baseUrl,
      mediaId,
      input.deviceId,
      input.deviceSecret
    );
  }

  if (currentUrl) return currentUrl;
  if (!storagePath) return null;

  const storage = getStorageProvider();
  const publicUrl = storage.getPublicDownloadUrl(storagePath);
  if (publicUrl) return publicUrl;

  try {
    return await storage.getSignedDownloadUrl(storagePath, 7 * 24 * 3600);
  } catch (err) {
    console.warn(
      `Failed to sign device manifest media storage_path=${storagePath}:`,
      err
    );
    return null;
  }
}

/** Missing-column errors from environments that have not applied the v1.5.0 DDL. */
function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (error.message || "").toLowerCase().includes("does not exist")
  );
}

/**
 * A successful manifest poll is itself proof that the screen is paired and can
 * reach the backend. Keep the device row present (and truthfully connected) so
 * a screen that is actively downloading or polling ads can never show OFFLINE
 * with empty connectivity telemetry in /client or /admin.
 *
 * Every update stays tenant-scoped and never overrides a revoked/pending
 * enrollment: callers only reach this helper after device auth succeeded.
 */
async function markDevicePresent(
  supabase: ReturnType<typeof createAdminClient>,
  deviceId: string,
  orgId: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const base = {
    last_seen_at: nowIso,
    last_heartbeat_at: nowIso,
    offline_alert_sent_at: null,
    status: "online",
    has_internet: true,
    internet_verified_at: nowIso,
  };

  try {
    const { data: current, error: readError } = await supabase
      .from("devices")
      .select("activated_at")
      .eq("id", deviceId)
      .eq("org_id", orgId)
      .maybeSingle();

    const fullPayload = {
      ...base,
      ...(readError || current?.activated_at ? {} : { activated_at: nowIso }),
    };
    const full = await supabase
      .from("devices")
      .update(fullPayload)
      .eq("id", deviceId)
      .eq("org_id", orgId);
    if (!full.error) return;

    // The enum migration may not have reached this environment yet. Keep the
    // connectivity truth separate from the status write so a screen polling
    // ads never appears OFFLINE with blank telemetry in the portal.
    const withoutStatus = await supabase
      .from("devices")
      .update({
        last_seen_at: nowIso,
        last_heartbeat_at: nowIso,
        offline_alert_sent_at: null,
        has_internet: true,
        internet_verified_at: nowIso,
        ...(readError || current?.activated_at ? {} : { activated_at: nowIso }),
      })
      .eq("id", deviceId)
      .eq("org_id", orgId);
    if (!withoutStatus.error) return;

    // Older deployments may lack the connectivity columns entirely. Preserve
    // the presence signal using only the columns that always exist.
    const minimal = await supabase
      .from("devices")
      .update({
        last_seen_at: nowIso,
        last_heartbeat_at: nowIso,
        offline_alert_sent_at: null,
      })
      .eq("id", deviceId)
      .eq("org_id", orgId);
    if (minimal.error) {
      console.warn("Manifest presence update failed:", minimal.error.message);
    }
  } catch (err) {
    // Presence is an architectural safety net, never a reason to fail a poll.
    console.warn("Manifest presence update unavailable:", err);
  }
}

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device, deviceSecret } = auth;
  const supabase = createAdminClient();
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
  ).replace(/\/+$/, "");

  type DeviceSettingsRow = {
    id: string;
    org_id: string;
    name: string;
    hardware_info: unknown;
    orientation: string | null;
    muted?: boolean | null;
    is_muted?: boolean | null;
    ticker_enabled?: boolean | null;
    ticker_text?: string | null;
    paused: boolean | null;
    kiosk_desired: boolean | null;
    status: string | null;
  };

  // Schema-resilient read: older environments without the new mute/ticker
  // columns still serve a manifest from hardware_info + is_muted.
  let deviceQueryResult = await supabase
    .from("devices")
    .select(
      "id, org_id, name, hardware_info, orientation, muted, is_muted, ticker_enabled, ticker_text, paused, kiosk_desired, status"
    )
    .eq("id", device.id)
    .eq("org_id", device.org_id)
    .maybeSingle();
  if (deviceQueryResult.error) {
    deviceQueryResult = (await supabase
      .from("devices")
      .select("id, org_id, name, hardware_info, orientation, is_muted, paused, kiosk_desired, status")
      .eq("id", device.id)
      .eq("org_id", device.org_id)
      .maybeSingle()) as typeof deviceQueryResult;
  }
  const deviceRow = deviceQueryResult.data as unknown as DeviceSettingsRow | null;
  const deviceError = deviceQueryResult.error;

  if (deviceError) {
    return NextResponse.json(
      {
        error: {
          code: "RESOLVER_ERROR",
          message: deviceError.message || "Failed to load device",
        },
      },
      { status: 500 }
    );
  }

  if (!deviceRow) {
    return NextResponse.json(
      { error: { code: "DEVICE_NOT_FOUND", message: "Device not found" } },
      { status: 404 }
    );
  }

  if (deviceRow.status && !isEnrolledDeviceStatus(deviceRow.status)) {
    return NextResponse.json(
      { error: { code: "DEVICE_INACTIVE", message: "Device is not active" } },
      { status: 403 }
    );
  }

  const syncMeta = getSyncMetaFromHardwareInfo(deviceRow.hardware_info);
  const hardwareTicker = getTickerFromHardwareInfo(deviceRow.hardware_info);
  const muted = resolveDeviceMuted(deviceRow as Record<string, unknown>);
  const ticker = {
    ...hardwareTicker,
    enabled:
      typeof (deviceRow as Record<string, unknown>).ticker_enabled === "boolean"
        ? Boolean((deviceRow as Record<string, unknown>).ticker_enabled)
        : hardwareTicker.enabled,
    text:
      typeof (deviceRow as Record<string, unknown>).ticker_text === "string"
        ? String((deviceRow as Record<string, unknown>).ticker_text).slice(0, 300)
        : hardwareTicker.text,
  };

  // Query the exact synced-group assignment table used by /client.
  const { data: fallback, error: fallbackError } = await supabase
    .from("device_fallback_playlists")
    .select("playlist_id")
    .eq("device_id", device.id)
    .maybeSingle();

  if (fallbackError) {
    return NextResponse.json(
      {
        error: {
          code: "RESOLVER_ERROR",
          message: fallbackError.message || "Failed to resolve assignment",
        },
      },
      { status: 500 }
    );
  }

  const playlistId =
    typeof fallback?.playlist_id === "string" ? fallback.playlist_id : null;

  let manifest: Manifest;

  if (playlistId) {
    let items: ManifestItem[] = [];
    if (!deviceRow.paused) {
      const { data: playlistItems, error: itemsError } = await supabase
        .from("playlist_items")
        .select(
          "id, media_id, position, duration_seconds, fit, transition, media_assets(id, type, title, storage_path, mime_type, size_bytes, sha256, duration_ms, url, instagram_url, deleted_at)"
        )
        .eq("playlist_id", playlistId)
        .order("position", { ascending: true });

      if (itemsError) {
        return NextResponse.json(
          {
            error: {
              code: "RESOLVER_ERROR",
              message: itemsError.message || "Failed to load playlist items",
            },
          },
          { status: 500 }
        );
      }

      const rows = (playlistItems ?? []) as PlaylistItemRow[];
      const built = await Promise.all(
        rows.map(async (row, index) => {
          const asset = normalizeAsset(row.media_assets);
          if (!asset) return null;
          if (asset.deleted_at) return null;

          // Do NOT skip items when sha256 is NULL or rights_confirmed is false.
          const existingUrl =
            typeof asset.url === "string" ? asset.url.trim() : "";
          const storagePath =
            typeof asset.storage_path === "string" ? asset.storage_path : null;
          const url = await buildDownloadUrl({
            storagePath,
            existingUrl: existingUrl || null,
            mediaId: asset.id || row.media_id,
            deviceId: device.id,
            deviceSecret,
            baseUrl,
          });

          const durationSeconds =
            typeof row.duration_seconds === "number" && row.duration_seconds > 0
              ? Math.round(row.duration_seconds)
              : typeof asset.duration_ms === "number" && asset.duration_ms > 0
                ? Math.max(1, Math.round(asset.duration_ms / 1000))
                : 10;

          const item: ManifestItem = {
            id: row.id,
            media_id: asset.id || row.media_id,
            type: asset.type ?? "image",
            title: asset.title ?? "Ad",
            storage_path: storagePath,
            mime_type: asset.mime_type,
            size_bytes: asset.size_bytes,
            sha256: asset.sha256 ?? null,
            duration_ms: durationSeconds * 1000,
            duration_seconds: durationSeconds,
            fit_mode: row.fit === "cover" ? "cover" : "contain",
            order_index:
              typeof row.position === "number" ? row.position : index,
            transition: row.transition ?? "fade",
            url,
            instagram_url: asset.instagram_url ?? null,
            state: "playing",
          };
          return item;
        })
      );

      items = built.filter((item): item is ManifestItem => Boolean(item));
    }

    manifest = {
      device_id: device.id,
      org_id: device.org_id,
      campaign_id: null,
      playlist_id: playlistId,
      paused: Boolean(deviceRow.paused),
      orientation: normalizeOrientation(deviceRow.orientation),
      is_muted: muted,
      muted,
      kiosk_desired: deviceRow.kiosk_desired !== false,
      items,
    };
  } else {
    // No direct fallback assignment; preserve campaign/legacy resolution.
    let resolved;
    try {
      resolved = await resolveManifestForDevice(device.id, device.org_id);
    } catch (err) {
      return NextResponse.json(
        {
          error: {
            code: "RESOLVER_ERROR",
            message: err instanceof Error ? err.message : "Failed to resolve manifest",
          },
        },
        { status: 500 }
      );
    }

    if (resolved.manifest.error) {
      const code = resolved.manifest.error.code || "MANIFEST_ERROR";
      const status =
        code === "DEVICE_NOT_FOUND"
          ? 404
          : code === "DEVICE_INACTIVE"
            ? 403
            : 400;
      return NextResponse.json({ error: resolved.manifest.error }, { status });
    }

    const resolvedItems = await Promise.all(
      (resolved.manifest.items || []).map(async (item) => {
        const existingUrl = typeof item.url === "string" ? item.url.trim() : "";
        const storagePath =
          typeof item.storage_path === "string" ? item.storage_path : null;
        const url = await buildDownloadUrl({
          storagePath,
          existingUrl: existingUrl || null,
          mediaId: item.media_id || item.id || null,
          deviceId: device.id,
          deviceSecret,
          baseUrl,
        });
        return { ...item, url, state: "playing" } as ManifestItem;
      })
    );

    manifest = {
      ...resolved.manifest,
      items: resolvedItems,
    };
  }

  if (manifest.device_id && manifest.device_id !== device.id) {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Manifest does not belong to this device",
        },
      },
      { status: 403 }
    );
  }

  // Both resolver branches must report the canonical mute state so a toggle
  // applies on the very next heartbeat or manifest refresh.
  manifest.muted = muted;
  manifest.is_muted = muted;

  const etag = buildManifestEtag(manifest, syncMeta, ticker);
  const clientEtag = request.headers.get("if-none-match");
  if (clientEtag && clientEtag === etag) {
    // A 304 still means a paired screen successfully polled the backend.
    await markDevicePresent(supabase, device.id, device.org_id);
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  }

  const syncEpochMs = toEpochMs(syncMeta.playlistStartedAt);
  const responseManifest = {
    ...manifest,
    items: manifest.items ?? [],
    state: manifest.paused ? "paused" : "playing",
    server_now_ms: Date.now(),
    sync_group_id: syncMeta.syncGroupId,
    playlist_started_at_ms: syncEpochMs,
    // Explicit epoch used by every player to derive the exact loop position.
    sync_epoch_ms: syncEpochMs,
    muted,
    is_muted: muted,
    ticker,
    // Top-level aliases keep older players and diagnostics in sync with the
    // nested ticker object.
    ticker_enabled: ticker.enabled,
    ticker_text: ticker.text,
    ticker_speed: ticker.speed,
  };

  const [{ error: syncUpdateError }] = await Promise.all([
    supabase
      .from("devices")
      .update({
        last_sync_at: new Date().toISOString(),
        last_manifest_etag: etag,
      })
      .eq("id", device.id)
      .eq("org_id", device.org_id),
    markDevicePresent(supabase, device.id, device.org_id),
  ]);
  if (syncUpdateError && !isMissingColumnError(syncUpdateError)) {
    console.warn("Manifest sync timestamp update failed:", syncUpdateError.message);
  }

  return NextResponse.json(responseManifest, {
    status: 200,
    headers: {
      ETag: etag,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
