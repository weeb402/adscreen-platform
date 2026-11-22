/**
 * AdScreen Android Release Archive
 * ==================================================================
 * Single source of truth for every shipped Android player build.
 *
 * ── Future release convention (v1.3.3, v1.3.4, v1.3.5, …) ─────────
 * 1. Copy the signed CI artifact to:
 *      apps/web/public/downloads/releases/adscreen-player-v<version>.apk
 * 2. Prepend a `defineRelease({ ... })` entry to `ANDROID_RELEASES`
 *    below. `downloadUrl` is generated automatically from `version`,
 *    so the archive path can never drift from the file name.
 * 3. Run `npm run releases:sync` to refresh
 *    `public/downloads/latest.json`. It verifies every archived APK's
 *    byte size and SHA-256 and mirrors this array for external scripts.
 * 4. Keep `/downloads/adscreen-player-latest.apk`, `/app-debug.apk`,
 *    `/downloads/latest.json` and the device update-check fallback
 *    pointing at the newest release so OTA continues working.
 *
 * `prependRelease()` is available for code paths that register a release
 * at runtime. It de-duplicates by versionCode and keeps the list sorted
 * newest-first, matching the order rendered on /download.
 */

export type ReleaseBadge = "Latest • Recommended" | "Stable" | "Legacy";
export type ReleaseBuildType = "Signed Release (R8 Hardened)" | "Debug";
export type ReleaseFilter = "latest" | "ota" | "sync" | "legacy";
export type ReleaseFilterId = "all" | ReleaseFilter;

export type AndroidRelease = {
  version: string;
  versionCode: number;
  releaseDate: string;
  badge: ReleaseBadge;
  buildType: ReleaseBuildType;
  bestFor: string;
  highlights: string[];
  improvementsOverPrevious: string[];
  downloadUrl: string;
  sizeBytes: number;
  sha256: string;
  downloadAvailable: boolean;
  filterTags: ReleaseFilter[];
  installNote?: string;
};

type ReleaseInput = Omit<AndroidRelease, "downloadUrl"> & {
  downloadUrl?: string;
};

export const RELEASE_ARCHIVE_PATH = "/downloads/releases";

/** Canonical archive file name for a version. */
export function releaseArchiveFileName(version: string): string {
  return `adscreen-player-v${version}.apk`;
}

/** Canonical public archive URL for a version. */
export function releaseArchiveUrl(version: string): string {
  return `${RELEASE_ARCHIVE_PATH}/${releaseArchiveFileName(version)}`;
}

/** Builds a release entry and auto-fills the archive URL when omitted. */
export function defineRelease(input: ReleaseInput): AndroidRelease {
  return {
    ...input,
    downloadUrl: input.downloadUrl ?? releaseArchiveUrl(input.version),
  };
}

/**
 * Registers a new release without touching the existing entries.
 * Used by future tooling and tests to prove the "prepend" convention.
 */
export function prependRelease(
  input: ReleaseInput,
  releases: AndroidRelease[] = ANDROID_RELEASES
): AndroidRelease[] {
  const next = defineRelease(input);
  return [next, ...releases.filter((release) => release.versionCode !== next.versionCode)]
    .sort((a, b) => b.versionCode - a.versionCode);
}

export const ANDROID_RELEASES: AndroidRelease[] = [
  defineRelease({
    version: "1.3.5",
    versionCode: 11,
    releaseDate: "2026-11-18",
    badge: "Latest • Recommended",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Android 7.0+ (API 24) standees that need reliable 500 MB on-device caching, 1 GB cloud quota enforcement, in-app manual/tutorial access, and the v1.3.4 transfer reliability fixes.",
    highlights: [
      "Android 7.0+ (API 24) compatibility hardening: minSdk 24 confirmed, core library desugaring enabled, OkHttp MODERN_TLS, and resilient EncryptedSharedPreferences initialization with safe MODE_PRIVATE fallback.",
      "500 MB hard on-device media cache ceiling: stale files are pruned before new downloads, LRU eviction protects active playlist media, and a non-blocking warning badge appears when a single playlist exceeds 500 MB.",
      "Web client portal enforces 30 MB per upload and 1 GB cloud storage quota with active-media storage metering (Storage Used: X MB / 1,024 MB) and immediate storage reclamation on delete.",
      "In-app User Manual & Video Guide: /manual with six printable setup sections, 45-second six-step tutorial video, always-available animated fallback, and quick access from /client and /download.",
      "Retains v1.3.4 reliability: resumable HTTP Range downloads, transfer status card, instant assignment activation, and audited kiosk exit via the per-device Exit PIN or PBKDF2 Emergency Recovery flow.",
    ],
    improvementsOverPrevious: [
      "Extends supported devices down to Android 7.0/7.1 and prevents startup crashes from encrypted-preference initialization failures.",
      "Prevents unbounded on-device cache growth by enforcing a 500 MB ceiling while keeping active playlist playback resilient.",
      "Adds clear upload/quota limits and a complete manual/tutorial flow so operators can self-serve setup and troubleshooting.",
    ],
    downloadUrl: releaseArchiveUrl("1.3.5"),
    sizeBytes: 3957754,
    sha256: "d3a0895409fde6bbc5c1d8e64b07ad28ebc35fbcc86ba72bc078d1ee9e274f03",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote:
      "Android 7.0+ (API 24) compatible. Signed with the production release key (b250d635…) so Device Owner screens update silently in place.",
  }),
  defineRelease({
    version: "1.3.4",
    versionCode: 10,
    releaseDate: "2026-11-18",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Every unattended standee that needs reliable large-media transfers, instant assignment playback, on-screen sync progress, and a verified on-site kiosk exit.",
    highlights: [
      "Resumable HTTP Range media downloads with 15-second connect / 60-second read timeouts, 64 KB streaming, `.tmp` → final atomic rename, byte-size and SHA-256 verification, so partial files never play.",
      "High-contrast Transfer Status Card on idle and sync screens: file x of y, percent, MB downloaded / total, filename, retry/error text, and automatic retry every 5 seconds.",
      "Assignment now activates every screen immediately: tenant-safe playlist writes, kiosk_active/kiosk_desired, paused=false, play + sync_now commands, and state: playing responses.",
      "Manifest URLs prefer non-expiring public URLs and fall back to 7-day presigned links; optional S3-compatible storage (Cloudflare R2 / Backblaze B2) with automatic Supabase fallback.",
      "Audited kiosk exit: 5 rapid corner taps open the PIN dialog; only the per-device Exit PIN synced from the server or a valid PBKDF2 Emergency Recovery code releases kiosk mode.",
      "After a verified recovery code, the Technician Control Panel can stop to Android Home, force re-sync and clear media cache, remove Device Owner lock, or uninstall the player.",
      "Idle and technician screens always show v1.3.4 (Build 10) and the short device ID.",
    ],
    improvementsOverPrevious: [
      "Fixes larger MP4 transfers that truncated or stalled at short read timeouts, leaving the screen on Ready.",
      "Fixes screens showing playing ads in /client while the device had not received the assigned items.",
      "Gives on-site staff a documented, per-device PIN and PBKDF2 recovery escape hatch with an auditable event trail.",
    ],
    downloadUrl: releaseArchiveUrl("1.3.4"),
    sizeBytes: 3875776,
    sha256: "3471fc9ad01d061d7ae5eb4e6b9e718eaeba681ace39d3d8e264f41fdbb8041f",
    downloadAvailable: true,
    filterTags: ["ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…) so Device Owner screens update silently in place.",
  }),
  defineRelease({
    version: "1.3.3",
    versionCode: 9,
    releaseDate: "2026-11-17",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Every unattended standee that needs reliable content sync, always-on Wi-Fi, and auditable proof of ad playback.",
    highlights: [
      "Strict numeric OTA gate: updates are offered only when remote.versionCode > BuildConfig.VERSION_CODE, so v1.3.2 never prompts to install itself.",
      "One canonical device-manifest resolver now powers /client summaries, /api/v1/player/sync, /api/v1/player/items, and /api/v1/device/manifest, with valid signed media URLs and state: playing.",
      "Idle screens bypass cached 304 ETags every 10 seconds until playable ads arrive and show download/decode errors directly on the Ready screen.",
      "Always-On Wi-Fi: boot, locked boot, quickboot, app launch/resume, coroutine watchdog, and a process-independent 10-second alarm watchdog re-enable the radio and reconnect saved networks.",
      "Offline-buffered Proof-of-Play: exact rendered milliseconds, UUID event IDs, atomic pending_impressions.json queue, 30-second and validated-network flush with event_id deduplication.",
      "Client and admin Proof-of-Play dashboards with KPI cards, range/screen filters, per-ad and per-screen runtime tables, and CSV export.",
    ],
    improvementsOverPrevious: [
      "Eliminates the v1.3.2 self-update loop and the synced-group screen that stayed on Ready while /client showed playing ads.",
      "Adds immutable per-play telemetry that survives offline periods and power cuts, giving clients exact runtime instead of scheduled duration.",
      "Keeps panels online automatically after power cuts even when Wi-Fi boots disabled or a saved network is marked down.",
    ],
    downloadUrl: releaseArchiveUrl("1.3.3"),
    sizeBytes: 3859196,
    sha256: "40a1b225f620df85902cb27cfd213d658729e74024cdb11e6ec1cfddb1c8d8d4",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…) so Device Owner screens update silently in place.",
  }),
  defineRelease({
    version: "1.3.2",
    versionCode: 8,
    releaseDate: "2026-11-17",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "All commercial standees and Android TVs that reboot daily or experience Wi-Fi drops — especially unattended Device Owner deployments.",
    highlights: [
      "Auto-Wi-Fi activation on boot and app launch through the new WifiAutoConnector.",
      "15-second offline Wi-Fi recovery watchdog: re-enables the radio, falls back to Device Owner `svc wifi enable`, and reconnects saved networks.",
      "Boot receiver now handles BOOT_COMPLETED, LOCKED_BOOT_COMPLETED, QUICKBOOT_POWERON, and HTC quickboot events.",
      "Instant <2s multi-screen clock re-sync when validated internet returns: uncached manifest fetch, serverClockOffsetMs recalculation, and exact positionInLoopMs jump.",
      "Retains the v1.3.1 live ticker, v1.3.0 silent OTA, R8 hardening, offline media cache, and kiosk lockdown.",
    ],
    improvementsOverPrevious: [
      "Recovers the Wi-Fi radio automatically after power cuts; v1.3.1 stayed offline when a panel booted with Wi-Fi disabled.",
      "Re-aligns every screen within about two seconds of validated internet instead of waiting for the next heartbeat or periodic update loop.",
      "Adds locked-boot and vendor quickboot launch paths, cutting time-to-playback after a cold boot.",
    ],
    downloadUrl: releaseArchiveUrl("1.3.2"),
    sizeBytes: 3842732,
    sha256: "fc579daeddfac31dd405db9961fcff0b067bccb193a0b2b0405c3b0f0a327d32",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…) so Device Owner screens update silently in place.",
  }),
  defineRelease({
    version: "1.3.1",
    versionCode: 7,
    releaseDate: "2026-11-16",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Retail stores, cafes, and clinics running announcements alongside video ads.",
    highlights: [
      "Live scrolling bottom marquee ticker bar with a 54dp overlay that does not interrupt video or image playback.",
      "Announcement text, color themes, and scroll speed managed live from /client.",
      "Target ticker messages to selected screens or all screens.",
      "Ticker settings cached offline so messages keep showing without network access.",
    ],
    improvementsOverPrevious: [
      "Adds announcements to existing video/image playlists without a second signage app.",
      "Portal ticker changes propagate in real time and survive offline restarts.",
      "Keeps the v1.3.0 silent OTA, R8 hardening, and kiosk foundation unchanged.",
    ],
    sizeBytes: 3842592,
    sha256: "e6702a4ab8edcc9976fa3e804d9faa33726a0ac59a04d2fdf8174aab97c9558d",
    downloadAvailable: true,
    filterTags: ["ota", "sync"],
    installNote:
      "Signed with the production release key; superseded by v1.3.2 for all Wi-Fi recovery and instant re-sync fixes.",
  }),
  defineRelease({
    version: "1.3.0",
    versionCode: 6,
    releaseDate: "2026-11-16",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Unattended field standees provisioned with Device Owner for silent OTA and kiosk lockdown.",
    highlights: [
      "Zero-touch silent OTA installer using PackageInstaller when the device is Device Owner.",
      "Instant online update check plus a 1-hour WorkManager fallback and MY_PACKAGE_REPLACED relaunch.",
      "R8 code obfuscation and shrinking; the release APK drops to ~3.7 MB from ~14.5 MB debug builds.",
      "EncryptedSharedPreferences for device credentials with safe migration from v1.2.2.",
      "Device Owner kiosk lockdown, 2-second crash watchdog, and 5-tap admin PIN exit.",
      "Web/API hardening: strict security headers, upload validation, and pairing rate limiting.",
    ],
    improvementsOverPrevious: [
      "Replaces manual Update Now prompts with background installation and automatic relaunch on Device Owner screens.",
      "Protects credentials with EncryptedSharedPreferences and shrinks the install with R8.",
      "Survives crashes and blocks local tampering, unlike earlier debug builds.",
    ],
    sizeBytes: 3842588,
    sha256: "d7c6ae46e4bf8d4d73823f90d57cb228cb7833f5f63931da31f09dd8da138667",
    downloadAvailable: true,
    filterTags: ["ota"],
    installNote:
      "Signed with the production release key; use v1.3.2 for Wi-Fi recovery on unattended panels.",
  }),
  defineRelease({
    version: "1.2.2",
    versionCode: 5,
    releaseDate: "2026-11-16",
    badge: "Legacy",
    buildType: "Debug",
    bestFor:
      "Multi-screen showrooms and testing environments without Device Owner.",
    highlights: [
      "Sub-400ms multi-screen clock-offset synchronization for Same Content sync groups.",
      "Per-screen playlists with Different Content per Screen.",
      "Copy from another screen and Save & Play workflows for fast multi-display setup.",
      "TextureView video rendering with decoder fallback, offline media cache, and in-app update checks.",
    ],
    improvementsOverPrevious: [
      "Introduces true synchronized multi-screen playback that v1.2.1 could not do.",
      "Lets each screen run its own playlist while shared groups stay frame-aligned.",
      "Simplifies provisioning many displays without overwriting each other.",
    ],
    sizeBytes: 14522568,
    sha256: "d94e73f6290d35669f7fc8cbaad92c65dabf4507c62e3bffc78af1d36d691ad5",
    downloadAvailable: true,
    filterTags: ["sync", "legacy"],
    installNote:
      "Debug build (com.adscreen.player.debug). It can coexist with the signed release but does not receive silent Device Owner OTA.",
  }),
  defineRelease({
    version: "1.2.1",
    versionCode: 4,
    releaseDate: "2026-11-16",
    badge: "Legacy",
    buildType: "Debug",
    bestFor:
      "Older Android 7/8/9 signage boards needing lightweight playback.",
    highlights: [
      "ExoPlayer TextureView hardware video rendering with decoder fallback.",
      "Eliminates black video screens on commercial display chips.",
      "In-app update check on launch and every 15 minutes with an Update Now prompt.",
      "Reliable Client Ads Loop rebuild plus an instant Unpair button.",
    ],
    improvementsOverPrevious: [
      "Fixes the black-screen decoder failures seen on signage boards in v1.2.0.",
      "Adds a self-update path so sideloaded screens can receive newer APKs.",
      "Frees screen slots immediately when a standee is unpaired.",
    ],
    sizeBytes: 14522568,
    sha256: "8e7348a5d0e9eb834f34e07c0feada78566423c542d37658d5a553a583557ea2",
    downloadAvailable: true,
    filterTags: ["legacy"],
    installNote:
      "Debug build (com.adscreen.player.debug). Best reserved for isolated legacy hardware or bench testing.",
  }),
  defineRelease({
    version: "1.2.0",
    versionCode: 3,
    releaseDate: "2026-11-16",
    badge: "Legacy",
    buildType: "Debug",
    bestFor:
      "Legacy test screens and first-generation Android boxes that only need basic looping and manual updates.",
    highlights: [
      "In-app update check on launch and every 15 minutes.",
      "Client Ads Loop rebuilds itself from the media library.",
      "Instant Unpair button frees a screen slot for reuse.",
    ],
    improvementsOverPrevious: [
      "Establishes automatic APK update checks for sideloaded screens.",
      "Self-heals the ad loop after playlist changes.",
      "Replaces manual screen cleanup with one-tap unpair.",
    ],
    sizeBytes: 14521988,
    sha256: "0740f6448c72105efb89c4b499373b61e304bd3f1100dbfd11f8cec4e70249ba",
    downloadAvailable: true,
    filterTags: ["legacy"],
    installNote:
      "Debug build (com.adscreen.player.debug). Historical baseline; prefer v1.3.2 for production.",
  }),
];

export const LATEST_ANDROID_RELEASE: AndroidRelease = ANDROID_RELEASES[0];

export const RELEASE_FILTERS: { id: ReleaseFilterId; label: string; hint: string }[] = [
  {
    id: "all",
    label: "All Versions",
    hint: "Every signed release and archived debug build",
  },
  {
    id: "ota",
    label: "Latest & Silent OTA",
    hint: "Device Owner silent updates and current production builds",
  },
  {
    id: "sync",
    label: "Multi-Screen Sync",
    hint: "Clock-offset alignment across multiple standees",
  },
  {
    id: "legacy",
    label: "Lightweight / Legacy",
    hint: "Older Android 7/8/9 boards and debug test builds",
  },
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function formatReleaseDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}
