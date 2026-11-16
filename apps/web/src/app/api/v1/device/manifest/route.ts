import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { defaultStorageProvider } from "@/lib/storage/provider";
import {
  buildClientAdManifestItems,
  syncClientAdPlaylist,
} from "@/lib/media/client-ads";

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
};

/**
 * Normalizes the resolver output into the canonical Android contract:
 * duration_ms (int), fit_mode ("contain" | "cover"), order_index (int),
 * media_id. This also keeps compatibility with databases still running the
 * previous resolver shape.
 */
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

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

  // Resolve manifest via the database stored procedure (single source of truth).
  const { data: rawManifest, error: rpcError } = await supabase.rpc("resolve_device_manifest", {
    p_device_id: device.id,
  });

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

  let manifest = normalizeManifest(rawManifest as Manifest);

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

  // Self-healing sync: a paired screen that is meant to play must never sit on
  // an empty playlist while the organization has active ads. Repair the
  // organization loop/fallback assignment, then retry the resolver.
  if (!manifest.paused && (!manifest.items || manifest.items.length === 0)) {
    await syncClientAdPlaylist(device.org_id, { deviceIds: [device.id] });

    const { data: retriedManifest } = await supabase.rpc("resolve_device_manifest", {
      p_device_id: device.id,
    });

    if (retriedManifest) {
      const retried = normalizeManifest(retriedManifest as Manifest);
      if (!retried.error && (retried.items?.length || 0) > 0) {
        manifest = retried;
      }
    }

    // Last resort: build the canonical contract directly from media_assets.
    if (!manifest.items || manifest.items.length === 0) {
      const fallbackItems = await buildClientAdManifestItems(device.org_id);
      if (fallbackItems.length > 0) {
        manifest = {
          ...manifest,
          items: fallbackItems as ManifestItem[],
          status: manifest.status,
        };
      }
    }
  }

  // Belt-and-braces tenancy check: the resolver is service-definer, so make
  // sure it resolved the device we authenticated.
  if (manifest.device_id && manifest.device_id !== device.id) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Manifest does not belong to this device" } },
      { status: 403 }
    );
  }

  // Compute a stable ETag *before* signing URLs so signed URL rotation does
  // not invalidate client-side caching.
  const stableManifestString = JSON.stringify(manifest);
  const etag = `"${crypto.createHash("sha1").update(stableManifestString).digest("hex")}"`;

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

  // Replace private storage paths with stable public HTTPS URLs (falling back
  // to a short-lived signed URL if the bucket is not publicly readable).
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

  const responseManifest = { ...manifest, items };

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
