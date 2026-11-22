import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";
import { getStorageProvider } from "@/lib/storage/provider";

export const runtime = "nodejs";

const MAX_SNAPSHOT_BYTES = 45 * 1024;

/**
 * Receives the Android player's low-resolution JPEG screen preview.
 *
 * The object is written to the private `media` bucket under the verified
 * device's organization, and only the storage path/timestamp are persisted on
 * the device row. Portal pages generate short-lived signed URLs server-side.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;

  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_SNAPSHOT_BYTES) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_SNAPSHOT_SIZE",
            message: `Snapshot must be between 1 and ${MAX_SNAPSHOT_BYTES} bytes`,
          },
        },
        { status: 400 }
      );
    }

    // JPEG SOI marker. Prevents arbitrary file types entering the bucket.
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return NextResponse.json(
        { error: { code: "INVALID_SNAPSHOT_FORMAT", message: "Snapshot must be a JPEG image" } },
        { status: 400 }
      );
    }

    const capturedAt = new Date().toISOString();
    const fileStamp = capturedAt.replace(/[:.]/g, "-");
    const storagePath = `${device.org_id}/snapshots/${device.id}/${fileStamp}.jpg`;

    const storage = getStorageProvider();
    await storage.uploadBytes(storagePath, bytes, "image/jpeg");

    const supabase = createAdminClient();
    const { data: existing, error: lookupError } = await supabase
      .from("devices")
      .select("snapshot_storage_path")
      .eq("id", device.id)
      .eq("org_id", device.org_id)
      .maybeSingle();

    if (lookupError) {
      throw new Error(lookupError.message);
    }

    const { error: updateError } = await supabase
      .from("devices")
      .update({
        snapshot_storage_path: storagePath,
        snapshot_captured_at: capturedAt,
      })
      .eq("id", device.id)
      .eq("org_id", device.org_id);

    if (updateError) {
      throw new Error(updateError.message);
    }

    const previousPath = existing?.snapshot_storage_path as string | null | undefined;
    if (previousPath && previousPath !== storagePath) {
      try {
        await storage.deleteFile(previousPath);
      } catch {
        // Best effort only: the new preview is already committed.
      }
    }

    return NextResponse.json({
      ok: true,
      storage_path: storagePath,
      captured_at: capturedAt,
      bytes: bytes.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to store screen snapshot";
    return NextResponse.json(
      { error: { code: "SNAPSHOT_UPLOAD_FAILED", message } },
      { status: 500 }
    );
  }
}
