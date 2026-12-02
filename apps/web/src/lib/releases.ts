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
    version: "1.6.2",
    versionCode: 16,
    releaseDate: "2026-12-01",
    badge: "Latest • Recommended",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Offline-first standees that can play ads from a USB pendrive with plug-in/copy/plug-out, while cloud uploads support large R2 media and Screen Pinning stays disabled.",
    highlights: [
      "USB Pendrive Mode: detects removable USB on insert/startup, copies /adscreen or supported root media (.mp4/.jpg/.jpeg/.png/.webp) alphabetically into filesDir/usb_playlist/ with atomic .tmp writes, shows copy progress, and loops locally after unplug/reboot.",
      "5-tap diagnostic HUD adds Playback Source toggle (Cloud/USB), Select USB Folder SAF fallback, and persisted offline settings: Photo Slide Duration, Orientation, Fit Mode, and Ticker Message.",
      "Screen Pinning/Lock Task is disabled in v1.6.2; fullscreen immersive mode, FLAG_KEEP_SCREEN_ON, BOOT_COMPLETED auto-start, and diagnostic HUD remain active.",
      "Web uploads support direct presigned PUT to Cloudflare R2 when configured (100 MB video / 15 MB image, MOV supported), with Supabase Storage 50 MB fallback when R2 env vars are unset.",
      "Android downloads use OkHttp connect 30s/read 180s/write 180s, atomic .tmp writes, and low-storage cleanup for cached media not in the active manifest when free internal storage drops below 1.5 GB.",
    ],
    improvementsOverPrevious: [
      "Adds offline USB playback so standees can run 24/7 without internet by copying ads locally and persisting the playlist across reboot and pendrive removal.",
      "Removes Screen Pinning / Lock Task prompts while preserving commercial fullscreen behavior and remote diagnostics.",
      "Raises upload capacity for large creative files via R2 presigned uploads and makes Android large-file downloads more resilient on slow connections.",
    ],
    sizeBytes: 3941675,
    sha256: "28b3c45eb8e121366e6511c7e6f0ad4ea99cddc99f0562833a7c0aa73496d2b1",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…). Screen Pinning/Lock Task is OFF in v1.6.2. OTA updates remain intentionally disabled for controlled rollout.",
  }),
  defineRelease({
    version: "1.6.1",
    versionCode: 15,
    releaseDate: "2026-11-30",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Commercial standees that must report live playback truthfully, count verified plays exactly, and stay visible in /client and /admin even when firmware reports Wi-Fi incompletely.",
    highlights: [
      "Heartbeats now publish live_state=playing only while ExoPlayer is actually rendering, and idle only when paused or the playlist is empty, so /client and /admin uptime reflect real screens.",
      "Proof-of-Play is logged on natural loop completion and server-driven jumps after at least 1,000 ms on screen, with failed logs queued durably and flushed on reconnect.",
      "Canonical v1 proof-of-play ingestion resolves tenancy from public.devices, accepts online devices, generates missing idempotency/event IDs, and returns ok:true with explicit accepted, duplicate and rejected event IDs.",
      "Verified plays, screen runtime, device sessions and Proof-of-Play aggregates now count both active and online devices, while revoked devices stay excluded.",
      "Validated internet paths with firmware that omits TRANSPORT_WIFI are reported as Wi-Fi connected, with connected-at telemetry and an HTTPS /api/health fallback probe.",
      "Preserves boot auto-start, FLAG_KEEP_SCREEN_ON, Lock Task/Screen Pinning, enforced mute, frame-driven ticker, 1.2-second server-clock sync and the 5-tap/5-key diagnostic HUD.",
      "Built for Android 7.0+ (minSdk 24) and signed with the persistent production release key (b250d635…), so sideloaded upgrades keep their signature.",
    ],
    improvementsOverPrevious: [
      "Fixes VERIFIED PLAYS and SCREEN RUNTIME reading zero because online devices were excluded and proof logs were dropped by a mismatched ingestion contract.",
      "Fixes paired panels appearing offline or with blank connectivity telemetry on AOSP boards that validate internet without advertising a Wi-Fi transport.",
      "Fixes live-state drift where a paused, idle or empty screen still counted as playing, and makes play logs auditable with 1-second minimum visible time.",
      "Restores Lock Task/Screen Pinning while leaving OTA updates intentionally paused for controlled rollout.",
    ],
    sizeBytes: 3908442,
    sha256: "c0e3909f1123b3a09274f98ed531bad674a292fc2bd236bc153e770bce633aa5",
    downloadAvailable: true,
    filterTags: ["ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…) so Device Owner screens update silently in place. OTA updates remain paused for controlled rollout; Lock Task/Screen Pinning is enabled.",
  }),
  defineRelease({
    version: "1.6.0",
    versionCode: 14,
    releaseDate: "2026-11-29",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Paired standees that must stay truthfully online, enforce remote mute instantly, keep synced ads on the same frame, and count every verified play.",
    highlights: [
      "Every successful paired-device manifest poll — including HTTP 304 — now backfills activation, last-seen, online status, Wi-Fi and verified-internet telemetry instead of leaving screens stuck OFFLINE.",
      "Heartbeat and proof-of-play writes survive deployment-order schema differences; verified plays land in playback_logs with either unique-index conflict target instead of an invisible buffer.",
      "Remote mute is applied immediately on manifest/urgent sync and re-applied by ExoPlayer on initialization, prepare, media-item transitions and playback-state changes.",
      "The ticker is now driven by real frame time, so Android animator duration scale 0 can no longer freeze scrolling text.",
      "Manifest and item responses carry server_now_ms, sync_epoch_ms and exact ordered items; clocks derive a monotonic offset and re-seek only when drift exceeds 1.2 seconds.",
      "A hidden top-right 5-tap or 3-second press reveals a 10-second diagnostic overlay with app version, device ID/code, heartbeat and play-log HTTP statuses, muted state and sync offset.",
      "Built for Android 7.0+ (minSdk 24) and signed with the persistent production release key (b250d635…), so sideloaded upgrades keep their signature.",
    ],
    improvementsOverPrevious: [
      "Fixes screens polling ads successfully while /client and /admin still showed OFFLINE with empty connectivity telemetry.",
      "Fixes zero VERIFIED PLAYS caused by an upsert conflict-target mismatch that routed impressions into the fallback buffer.",
      "Fixes remote mute arriving late and synced groups drifting by hundreds of milliseconds after clock skew.",
      "Replaces animator-based marquee with a frame-driven ticker that works on locked-down signage ROMs.",
    ],
    sizeBytes: 3908442,
    sha256: "584e45de7a254c6d1f1ba8f7d51f95b581f16efce12b198684906318ac62c835",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…) so Device Owner screens update silently in place. OTA updates and screen pinning remain paused for version testing.",
  }),
  defineRelease({
    version: "1.5.0",
    versionCode: 13,
    releaseDate: "2026-11-29",
    badge: "Stable",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Unattended standees that must report exact activation, Wi-Fi and verified-internet timestamps and recover instantly when shop internet returns.",
    highlights: [
      "Records the first activation time at boot and app start, then the exact Wi-Fi connection and HTTPS-verified internet moments on every device.",
      "Every network candidate must pass a real 5-second HTTPS probe to /api/health before it counts as online, so router-only or captive-portal Wi-Fi is never reported as internet.",
      "On first verified internet the player sends an urgent heartbeat, drains the durable proof-of-play queue with backoff, and pulls a fresh manifest.",
      "While Wi-Fi stays connected but the probe fails, a 30-second retry loop automatically detects ISP recovery without a manual reconnect.",
      "/client and /admin now show Activated, Wi-Fi, and Internet labels with exact timestamps, and /api/device/proof-of-play provides a canonical ingestion path.",
      "Built for Android 7.0+ (minSdk 24) and signed with the persistent production release key (b250d635…), so sideloaded upgrades keep their signature.",
    ],
    improvementsOverPrevious: [
      "Turns Wi-Fi capabilities from a hopeful signal into a verified fact before any heartbeat, proof-of-play flush, or fresh sync is trusted.",
      "Makes outages and recoveries auditable down to the second from both the device and the portal, instead of relying on last-seen heartbeats.",
      "Flushes an offline shift's impressions as soon as the HTTPS probe succeeds, with retry backoff and server-side event_id deduplication.",
    ],
    sizeBytes: 3908442,
    sha256: "fb1dd2fc9cd1b9b2a9d4835ec775b3a8df454fb6efb6a77ef74222f7aee4996e",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote:
      "Signed with the production release key (b250d635…) so Device Owner screens update silently in place. OTA updates and screen pinning remain paused for version testing.",
  }),
  defineRelease({
    version: "1.4.0-test",
    versionCode: 12,
    releaseDate: "2026-11-28",
    badge: "Legacy",
    buildType: "Signed Release (R8 Hardened)",
    bestFor:
      "Multi-version QA teams validating the P0-hardened, unpinned player on current Android 7.0-16 hardware.",
    highlights: [
      "Signed release build with every OTA update entry point and screen-pinning helper short-circuited for multi-version testing.",
      "A high-contrast basicMarquee ticker, persisted remote mute, and a clean transfer footer once media downloads finish.",
      "Faster media sync with 302 redirects, asset-ID download dedupe, and exact analytics beyond the 1,000-row API cap.",
      "Built for Android 7.0+ (minSdk 24) and signed with the persistent production release key (b250d635…), so replacing an existing install never fails with a signature mismatch.",
    ],
    improvementsOverPrevious: [
      "Adds session-based ON/OFF uptime, ticker persistence, and remote mute alongside the current P0 security hardening while keeping OTA and Lock Task behavior paused.",
      "Makes Ready-Waiting-for-Content diagnosable on-device and reduces offline/idle stalls while waiting for ads.",
    ],
    sizeBytes: 3892058,
    sha256: "905cf4d1f6200c31548587ad56c04a2839052e32c6ae777851402806177ad72e",
    downloadAvailable: true,
    filterTags: ["latest", "sync"],
    installNote:
      "Signed release build for QA, using the production release key (b250d635…) so upgrades do not hit a signature mismatch. OTA updates and screen pinning are intentionally disabled; do not deploy to production panels.",
  }),
  defineRelease({
    version: "1.3.5",
    versionCode: 11,
    releaseDate: "2026-11-18",
    badge: "Stable",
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
    sizeBytes: 16375532,
    sha256: "fefe7e642efe8f0fffca142cdcd9d7e35d8cc1f3555cc46bffd89b42a91a8fbc",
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
    sizeBytes: 15523505,
    sha256: "4d9c07f3c783e9091369465ecddf5b67a06a7a64cdb81bf7e251d9f43b57394d",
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
    sizeBytes: 15490474,
    sha256: "3659a29f5f41dea57c17c58f868185b8aac9542426638a35591f5e767ce03c01",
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
    sizeBytes: 15441183,
    sha256: "68fe16ca828e8ef36afdcfeb7b76d2497c35986f7eec1370225ede31e73b25eb",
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
    sizeBytes: 15441051,
    sha256: "08864a8d85dd3e44498eec63bf8dc1c7381a96773c0b9d5a795cce05b17a7e5c",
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
    sizeBytes: 15424667,
    sha256: "18538c9f7f5bb1ec9b26ccf49b07a0ecd2bfe666101834fd629323a4e03655dc",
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
    sha256: "ee0406261ea5fec6c89bcc54dd3a5459c9549351017107b88c01bc9e9b558d10",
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
    sha256: "a6a5070cf86b43aa0a04ebd6bcdeb80e69ab37bc074e82ff3dc43429cf1e21f1",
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
    sha256: "adc2ab335095ee16e5a4c381f0cdaf815d86f82951cf6c7ad0929c1048eff583",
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
