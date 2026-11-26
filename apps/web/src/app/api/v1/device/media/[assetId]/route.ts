import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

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

  const { data: blob, error: downloadError } = await supabase.storage
    .from("media")
    .download(targetPath);

  if (downloadError || !blob) {
    return NextResponse.json(
      {
        error: {
          code: "STORAGE_DOWNLOAD_FAILED",
          message: downloadError?.message || "Failed to download media",
        },
      },
      { status: 502 }
    );
  }

  const contentType =
    (typeof media.mime_type === "string" && media.mime_type.trim()) ||
    blob.type ||
    "application/octet-stream";

  const headers = new Headers();
  headers.set("Content-Type", contentType);
  if (typeof media.size_bytes === "number" && media.size_bytes > 0) {
    headers.set("Content-Length", String(media.size_bytes));
  } else if (typeof blob.size === "number" && blob.size > 0) {
    headers.set("Content-Length", String(blob.size));
  }
  headers.set("Cache-Control", "private, max-age=3600");
  headers.set("X-Content-Type-Options", "nosniff");

  return new NextResponse(blob.stream(), { status: 200, headers });
}
