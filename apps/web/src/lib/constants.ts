export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "AdScreen Platform";

/**
 * Direct download URL for the latest sideloadable Android player APK.
 *
 * Set NEXT_PUBLIC_ANDROID_APK_URL in Vercel / .env.local to the public
 * Supabase Storage (or GitHub release) URL. The fallback points at the
 * GitHub releases page so the button never becomes a dead link.
 */
export const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL ||
  "https://dtokpxjcrcyrwzisrvva.supabase.co/storage/v1/object/public/releases/adscreen-player-latest.apk";

export const ANDROID_APP_VERSION = "1.2.2";
export const ANDROID_APP_VERSION_CODE = 5;
export const ANDROID_APK_SIZE = "~14 MB";
export const ANDROID_MIN_VERSION = "Android 7.0+";
