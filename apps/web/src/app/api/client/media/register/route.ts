import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkStorageCapacity } from "@/lib/db/quotas";
import { logAuditEvent } from "@/lib/db/saas-store";
import { MEDIA_BUCKET, getClientUploadContext, validateClientUploadMetadata } from "@/lib/media/upload";
import { syncClientAdPlaylist } from "@/lib/media/client-ads";

export const dynamic = "force-dynamic";

function positiveInteger(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

export async function POST(req: NextRequest) {
  const context = await getClientUploadContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const body = await req.json().catch(() => null);
  const storagePath = typeof body?.storagePath === "string" ? body.storagePath.trim() : "";
  const filename = storagePath.split("/").pop() || "";

  if (
    !storagePath ||
    !storagePath.startsWith(`${context.orgId}/`) ||
    storagePath.includes("..") ||
    storagePath.split("/").length < 2
  ) {
    return NextResponse.json({ error: "Invalid storage path." }, { status: 400 });
  }

  const metadata = validateClientUploadMetadata({
    filename,
    contentType: body?.mimeType,
    size: body?.sizeBytes,
  });

  if (!metadata.ok) {
    return NextResponse.json({ error: metadata.error }, { status: 400 });
  }

  const quota = await checkStorageCapacity(context.orgId, metadata.value.size);
  if (!quota.ok) {
    return NextResponse.json(
      { error: quota.error, code: quota.code },
      { status: quota.status }
    );
  }

  const isVideo = metadata.value.contentType.startsWith("video/");
  const durationSec = Math.min(
    60,
    Math.max(5, Math.round(Number(body?.durationSec) || (isVideo ? 15 : 10)))
  );
  const requestedTitle = typeof body?.title === "string" ? body.title.trim() : "";
  const title = (requestedTitle || filename.replace(/\.[^/.]+$/, "")).slice(0, 255);
  const width = positiveInteger(body?.width);
  const height = positiveInteger(body?.height);

  const admin = createAdminClient();
  const { data: mediaRow, error: dbError } = await admin
    .from("media_assets")
    .insert({
      org_id: context.orgId,
      title,
      type: isVideo ? "video" : "image",
      storage_path: storagePath,
      mime_type: metadata.value.contentType,
      size_bytes: metadata.value.size,
      width,
      height,
      duration_ms: durationSec * 1000,
      created_by: context.userId,
    })
    .select()
    .single();

  if (dbError || !mediaRow) {
    await admin.storage
      .from(MEDIA_BUCKET)
      .remove([storagePath])
      .catch(() => undefined);
    return NextResponse.json(
      { error: `Database entry failed: ${dbError?.message || "Unknown database error."}` },
      { status: 500 }
    );
  }

  await logAuditEvent({
    orgId: context.orgId,
    actorEmail: context.userEmail,
    action: "media_uploaded",
    entityType: "media",
    entityId: mediaRow.id,
    metadata: {
      filename,
      size: metadata.value.size,
      mime: metadata.value.contentType,
    },
  });

  // Add the new asset to the Client Ads Loop and assign the loop to every
  // paired screen so the next manifest poll can play it immediately.
  await syncClientAdPlaylist(context.orgId);

  revalidatePath("/client");

  return NextResponse.json({
    media: {
      id: mediaRow.id,
      title: mediaRow.title,
      type: mediaRow.type,
      storage_path: mediaRow.storage_path,
      size_bytes: mediaRow.size_bytes,
      width,
      height,
      duration_sec: durationSec,
    },
  });
}
