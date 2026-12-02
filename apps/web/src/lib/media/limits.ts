/**
 * Shared client upload and storage quota limits.
 *
 * R2 active: 100 MB video / 15 MB image. Fallback (Supabase Storage): 50 MB cap.
 */

export const CLIENT_STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB
export const CLIENT_STORAGE_QUOTA_MB = 1024;

export const R2_VIDEO_MAX_BYTES = 100 * 1024 * 1024; // 100 MB
export const R2_IMAGE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB
export const SUPABASE_UPLOAD_MAX_BYTES = 50 * 1024 * 1024; // 50 MB fallback

// Backwards-compatible exports; prefer mode-aware helpers below.
export const CLIENT_UPLOAD_MAX_BYTES = SUPABASE_UPLOAD_MAX_BYTES;
export const CLIENT_UPLOAD_MAX_MB = 50;

export const CLIENT_UPLOAD_SIZE_ERROR =
  "File exceeds the maximum allowed upload size. Videos up to 100 MB and images up to 15 MB are supported when Cloudflare R2 is configured; otherwise the limit is 50 MB.";

export const CLIENT_UPLOAD_ADVICE =
  "Max 100 MB video / 15 MB image";

export function isR2UploadEnabled(): boolean {
  return (process.env.R2_BUCKET_NAME || "").trim().length > 0;
}

export function getUploadLimitBytes(contentType: string): number {
  const ct = (contentType || "").toLowerCase();
  if (isR2UploadEnabled()) {
    return ct.startsWith("video/") ? R2_VIDEO_MAX_BYTES : R2_IMAGE_MAX_BYTES;
  }
  return SUPABASE_UPLOAD_MAX_BYTES;
}

export function getUploadAdvice(): string {
  return isR2UploadEnabled()
    ? "Max 100 MB video / 15 MB image"
    : "Max 50 MB per file (Supabase Storage fallback).";
}

export function formatStorageUsageMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb <= 0) return "0";
  if (mb >= 100) return Math.round(mb).toLocaleString("en-US");
  const fixed = mb.toFixed(1);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}
