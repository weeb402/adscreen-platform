/**
 * Shared client upload and storage quota limits.
 *
 * Keep these values in sync with quota enforcement, upload validation,
 * and UI messaging. Imported by both server and client code.
 */

export const CLIENT_UPLOAD_MAX_BYTES = 30 * 1024 * 1024; // 30 MB
export const CLIENT_STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB

export const CLIENT_UPLOAD_MAX_MB = 30;
export const CLIENT_STORAGE_QUOTA_MB = 1024;

export const CLIENT_UPLOAD_SIZE_ERROR =
  "File exceeds the maximum allowed size of 30 MB. For larger videos, export a compressed 1080p MP4 (H.264/AAC) and try again.";

export const CLIENT_UPLOAD_ADVICE =
  "Max 30 MB per file. For larger videos, export a compressed 1080p MP4 (H.264/AAC).";

export function formatStorageUsageMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb <= 0) return "0";
  if (mb >= 100) return Math.round(mb).toLocaleString("en-US");
  const fixed = mb.toFixed(1);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}
