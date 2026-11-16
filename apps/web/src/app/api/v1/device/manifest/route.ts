import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { defaultStorageProvider } from "@/lib/storage/provider";
import { getSyncMetaFromHardwareInfo, getTickerFromHardwareInfo } from "@/lib/media/client-ads";

type ManifestItem = {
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
};

type Manifest = {
  device_id?: string;
  org_id?: string;
  campaign_id?: string | null;
  playlist_id?: string | null;
  paused?: boolean;
  orientation?: string;
  kiosk_desired?: boolean;
  items?: ManifestItem[];
  error?: { code?: string; message?: string };
  status?: string;
  hardware_info?: unknown;
  sync_group_id?: string | null;
  playlist_started_at_ms?: number | null;
  server_now_ms?: number;
};

function normalizeManifest(manifest: Manifest): Manifest {
  const items = Array.isArray(manifest.items) ? manifest.items : [];

  return {
    ...manifest,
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
        fit_mode: fit,
        order_index:
          typeof item.order_index === "number" ? item.order_index : index,
      };
    }),
  };
}

function toEpochMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

  const { data: rawManifest, error: rpcError } = await supabase.rpc(
    "resolve_device_manifest",
    { p_device_id: device.id }
  );

  if (rpcError || !rawManifest) {
    return NextResponse.json(
      {
        error: {
          code: "RESOLVER_ERROR",
          message: rpcError?.message || "Failed to resolve manifest",
        },
      },
      { status: 500 }
    );
  }

  const manifest = normalizeManifest(rawManifest as Manifest);

  if (manifest.error) {
    const code = manifest.error.code || "MANIFEST_ERROR";
    const status =
      code === "DEVICE_NOT_FOUND"
        ? 404
        : code === "DEVICE_INACTIVE"
          ? 403
          : 400;
    return NextResponse.json({ error: manifest.error }, { status });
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

  // Read sync metadata (stored in hardware_info for schema compatibility).
  const { data: deviceRow } = await supabase
    .from("devices")
    .select("hardware_info")
    .eq("id", device.id)
    .eq("org_id", device.org_id)
    .maybeSingle();

  const deviceHardwareInfo = (deviceRow as { hardware_info?: unknown } | null)?.hardware_info;
  const syncMeta = getSyncMetaFromHardwareInfo(deviceHardwareInfo);
  const ticker = getTickerFromHardwareInfo(deviceHardwareInfo);

  // Strict per-device assignment: do not inject org-wide fallbacks. If the
  // resolved manifest has no items, the screen should show "Waiting for Content".

  // Stable ETag excludes volatile fields (signed URLs, server clock, sync clock).
  const stablePayload = {
    device_id: manifest.device_id,
    org_id: manifest.org_id,
    campaign_id: manifest.campaign_id ?? null,
    playlist_id: manifest.playlist_id ?? null,
    paused: Boolean(manifest.paused),
    orientation: manifest.orientation ?? "auto",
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
      url: item.url ?? null,
      instagram_url: item.instagram_url ?? null,
    })),
  };
  const etag = `"${crypto
    .createHash("sha1")
    .update(JSON.stringify(stablePayload))
    .digest("hex")}"`;

  const clientEtag = request.headers.get("if-none-match");
  if (clientEtag && clientEtag === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache, no-transform",
      },
    });
  }

  const items = await Promise.all(
    (manifest.items || []).map(async (item) => {
      if (!item.storage_path) return item;

      const publicUrl = defaultStorageProvider.getPublicDownloadUrl(item.storage_path);
      if (publicUrl) {
        return { ...item, url: publicUrl };
      }

      try {
        const signedUrl = await defaultStorageProvider.getSignedDownloadUrl(
          item.storage_path,
          3600
        );
        return { ...item, url: signedUrl };
      } catch (err) {
        console.warn(
          `Failed to sign manifest media ${item.media_id || item.id}:`,
          err
        );
        return item;
      }
    })
  );

  const responseManifest = {
    ...manifest,
    items,
    server_now_ms: Date.now(),
    sync_group_id: syncMeta.syncGroupId,
    playlist_started_at_ms: toEpochMs(syncMeta.playlistStartedAt),
    ticker,
  };

  await supabase
    .from("devices")
    .update({
      last_sync_at: new Date().toISOString(),
      last_manifest_etag: etag,
    })
    .eq("id", device.id)
    .eq("org_id", device.org_id);

  return NextResponse.json(responseManifest, {
    status: 200,
    headers: {
      ETag: etag,
      "Cache-Control": "private, no-cache, no-transform",
    },
  });
}
