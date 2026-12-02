import { NextRequest, NextResponse } from "next/server";
import { checkStorageCapacity } from "@/lib/db/quotas";
import { getStorageProvider, isS3StorageEnabled } from "@/lib/storage/provider";
import {
  ensureMediaBucket,
  getClientUploadContext,
  validateClientUploadMetadata,
} from "@/lib/media/upload";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const context = await getClientUploadContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const body = await req.json().catch(() => null);
  const metadata = validateClientUploadMetadata({
    filename: body?.filename,
    contentType: body?.contentType,
    size: body?.size,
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

  try {
    // Supabase buckets are created/repaired lazily. S3/R2/B2 buckets must be
    // provisioned by the operator, so no bucket setup call is needed.
    if (!isS3StorageEnabled()) {
      await ensureMediaBucket();
    }
    const signed = await getStorageProvider().createSignedUploadUrl(
      context.orgId,
      metadata.value.filename,
      metadata.value.contentType
    );

    return NextResponse.json({
      uploadUrl: signed.uploadUrl,
      storagePath: signed.storagePath,
      provider: signed.provider,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create a signed upload URL.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
