import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { getStorageProvider } from "@/lib/storage/provider";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ assetId: string }> }
) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { assetId: rawAssetId } = await params;
  const assetId = typeof rawAssetId === "string" ? rawAssetId.trim() : "";
  if (!assetId) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "assetId is required" } },
      { status: 400 }
    );
  }

  const { device } = auth;
  const supabase = createAdminClient();

  const { data: media, error } = await supabase
    .from("media_assets")
    .select("id, storage_path, org_id, mime_type, size_bytes, title")
    .eq("id", assetId)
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
      { error: { code: "NOT_FOUND", message: "Media asset not found" } },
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

  // Never pipe multi-MB media through a Vercel Function. Issue a short-lived
  // signed (or configured public) object URL instead; OkHttp follows 302s.
  const storage = getStorageProvider();
  let redirectUrl: string | null = null;
  try {
    redirectUrl = storage.getPublicDownloadUrl(targetPath);
    if (!redirectUrl) redirectUrl = await storage.getSignedDownloadUrl(targetPath, 300);
  } catch (signError) {
    return NextResponse.json(
      {
        error: {
          code: "STORAGE_SIGN_FAILED",
          message:
            signError instanceof Error ? signError.message : "Failed to sign media URL",
        },
      },
      { status: 502 }
    );
  }

  if (!redirectUrl) {
    return NextResponse.json(
      {
        error: {
          code: "STORAGE_DOWNLOAD_FAILED",
          message: "No download URL is available for this asset",
        },
      },
      { status: 502 }
    );
  }

  return new NextResponse(null, {
    status: 302,
    headers: {
      Location: redirectUrl,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
