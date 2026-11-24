import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { getStorageProvider } from "@/lib/storage/provider";

export async function POST(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

  try {
    const body = await request.json().catch(() => ({}));
    const mediaId =
      typeof body?.media_id === "string" ? body.media_id.trim() : "";

    // storage_path is never accepted from the client: a compromised player
    // must not be able to request another tenant's storage object.
    if (!mediaId) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "media_id is required",
          },
        },
        { status: 400 }
      );
    }

    const { data: media, error } = await supabase
      .from("media_assets")
      .select("id, storage_path, org_id")
      .eq("id", mediaId)
      .eq("org_id", device.org_id)
      .is("deleted_at", null)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: error.message } },
        { status: 500 }
      );
    }

    if (!media?.storage_path) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Media asset not found in organization",
          },
        },
        { status: 404 }
      );
    }

    const targetPath = String(media.storage_path);
    if (!targetPath.startsWith(`${device.org_id}/`)) {
      return NextResponse.json(
        {
          error: {
            code: "FORBIDDEN",
            message: "Cross-organization storage access forbidden",
          },
        },
        { status: 403 }
      );
    }

    const storageProvider = getStorageProvider();
    const publicUrl = storageProvider.getPublicDownloadUrl(targetPath);
    const downloadUrl =
      publicUrl ?? (await storageProvider.getSignedDownloadUrl(targetPath, 7 * 24 * 3600));

    return NextResponse.json({
      media_id: media.id,
      storage_path: targetPath,
      download_url: downloadUrl,
      expires_in: publicUrl ? 0 : 7 * 24 * 3600,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate media URL";
    return NextResponse.json({ error: { code: "INTERNAL_ERROR", message } }, { status: 500 });
  }
}
