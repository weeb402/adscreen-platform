import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  CLIENT_UPLOAD_ADVICE,
  CLIENT_UPLOAD_MAX_BYTES,
  CLIENT_UPLOAD_SIZE_ERROR,
} from "@/lib/media/limits";

export const MEDIA_BUCKET = "media";
export { CLIENT_UPLOAD_MAX_BYTES };
export const CLIENT_UPLOAD_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
] as const;

const CLIENT_UPLOAD_ROLES = new Set(["owner", "admin", "editor"]);
const CLIENT_UPLOAD_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "mp4"]);

export type ClientUploadContext =
  | {
      ok: true;
      userId: string;
      userEmail: string;
      orgId: string;
      role: string;
    }
  | {
      ok: false;
      error: string;
      status: 401 | 403;
    };

export async function getClientUploadContext(): Promise<ClientUploadContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Authentication required.", status: 401 };
  }

  const { data: member, error } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message, status: 403 };
  }

  if (!member?.org_id || !CLIENT_UPLOAD_ROLES.has(member.role)) {
    return {
      ok: false,
      error: "Permission denied: an editor, admin, or owner role is required.",
      status: 403,
    };
  }

  return {
    ok: true,
    userId: user.id,
    userEmail: user.email || "client",
    orgId: member.org_id,
    role: member.role,
  };
}

/**
 * Ensures the service-role-managed media bucket exists and is public so the
 * Android player can download uploaded assets directly over HTTPS. Existing
 * buckets are repaired in place, since a bucket created before this check was
 * added may have been left private.
 */
export async function ensureMediaBucket(): Promise<void> {
  const admin = createAdminClient();
  const { data: buckets, error } = await admin.storage.listBuckets();

  if (error) {
    throw new Error(`Could not inspect Supabase Storage buckets: ${error.message}`);
  }

  const existing = (buckets || []).find(
    (bucket) => bucket.name === MEDIA_BUCKET
  );

  if (existing) {
    if (existing.public) return;

    const { error: updateError } = await admin.storage.updateBucket(
      MEDIA_BUCKET,
      { public: true }
    );

    if (updateError) {
      throw new Error(
        `Could not make Supabase Storage bucket '${MEDIA_BUCKET}' public: ${updateError.message}`
      );
    }
    return;
  }

  const { error: createError } = await admin.storage.createBucket(MEDIA_BUCKET, {
    public: true,
  });

  if (createError && !/already exists/i.test(createError.message)) {
    throw new Error(
      `Could not create Supabase Storage bucket '${MEDIA_BUCKET}': ${createError.message}`
    );
  }
}

export type ClientUploadMetadata = {
  filename: string;
  contentType: string;
  size: number;
};

export function validateClientUploadMetadata(input: {
  filename: unknown;
  contentType: unknown;
  size: unknown;
}):
  | { ok: true; value: ClientUploadMetadata }
  | { ok: false; error: string } {
  const filename = typeof input.filename === "string" ? input.filename.trim() : "";
  const contentType =
    typeof input.contentType === "string" ? input.contentType.trim().toLowerCase() : "";
  const size = Number(input.size);

  if (!filename || filename.length > 255) {
    return { ok: false, error: "A valid file name is required." };
  }

  const ext = filename.includes(".") ? filename.split(".").pop()?.toLowerCase() || "" : "";
  if (!CLIENT_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: "Unsupported file extension. Allowed extensions: .jpg, .jpeg, .png, .webp, .mp4.",
    };
  }

  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: "The file is empty or its size is invalid." };
  }

  if (size > CLIENT_UPLOAD_MAX_BYTES) {
    return {
      ok: false,
      error: CLIENT_UPLOAD_SIZE_ERROR,
    };
  }

  if (!CLIENT_UPLOAD_MIME_TYPES.includes(contentType as (typeof CLIENT_UPLOAD_MIME_TYPES)[number])) {
    return {
      ok: false,
      error: `Unsupported file format '${contentType || "unknown"}'. Allowed formats: JPG, PNG, WebP, MP4.`,
    };
  }

  const mimeExtOk =
    (contentType === "image/jpeg" && (ext === "jpg" || ext === "jpeg")) ||
    (contentType === "image/png" && ext === "png") ||
    (contentType === "image/webp" && ext === "webp") ||
    (contentType === "video/mp4" && ext === "mp4");
  if (!mimeExtOk) {
    return { ok: false, error: "File extension does not match the provided MIME type." };
  }

  return {
    ok: true,
    value: { filename, contentType, size },
  };
}
