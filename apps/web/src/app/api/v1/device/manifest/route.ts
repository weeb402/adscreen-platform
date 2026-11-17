import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import {
  buildManifestEtag,
  resolveManifestForDevice,
  signManifestItems,
  toEpochMs,
} from "@/lib/player/manifest";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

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

  const { manifest, syncMeta, ticker } = resolved;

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

  const etag = buildManifestEtag(manifest, syncMeta, ticker);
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

  const items = await signManifestItems(manifest.items || []);
  const responseManifest = {
    ...manifest,
    items,
    state: manifest.paused ? "paused" : "playing",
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
