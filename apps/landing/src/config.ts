export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "AdScreen Platform";

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
export const LANDING_URL = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3001";

/**
 * Prefer the hosted APK URL injected at build time. When it is not set, send
 * visitors to the download section of the main AdScreen web application.
 */
export const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL || `${APP_URL}/#download`;

export const FEATURES = {
  // Sign in and account creation links enabled pointing to dashboard (apps/web)
  signIn: true,
  // Web Player turned on once Phase D web player is verified
  webPlayer: false,
  // Direct APK download enabled backed by real build
  apkDownload: true,
};

export interface SiteConfig {
  appName: string;
  appUrl: string;
  landingUrl: string;
  contactEmail?: string;
  githubUrl?: string;
  twitterUrl?: string;
}

export const siteConfig: SiteConfig = {
  appName: APP_NAME,
  appUrl: APP_URL,
  landingUrl: LANDING_URL,
};
