import { NextRequest, NextResponse } from "next/server";
import { checkStorageCapacity } from "@/lib/db/quotas";
import { defaultStorageProvider } from "@/lib/storage/provider";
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
    await ensureMediaBucket();
    const signed = await defaultStorageProvider.createSignedUploadUrl(
      context.orgId,
      metadata.value.filename
    );

    return NextResponse.json({
      uploadUrl: signed.uploadUrl,
      storagePath: signed.storagePath,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create a signed upload URL.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
