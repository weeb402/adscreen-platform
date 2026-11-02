# Feature Status Table - AdScreen Platform

Classification legend:
- **[A] Fully implemented and tested**
- **[B] Partially implemented** (state exactly what is missing)
- **[C] Requires device provisioning or administrator configuration** (state exact steps)
- **[D] Not supported by the target operating system** (state why)

---

## Comprehensive Platform Feature Status (Phases 0 - 9)

| Module / Feature | Status | Implementation Details & Real Test Results |
|---|:---:|---|
| **Environment Scaffold & Hygiene (Phase 0)** | **[A]** | Node v24, OpenJDK 21, Android SDK platform 35/36, Git, Gradle 8.11.1, Next.js 15, `.gitignore` strictly enforced, `.env.example` committed. |
| **Database Schema & Migrations (Phase 1)** | **[A]** | 10 Enums, 21 multi-tenant tables, `updated_at` triggers, `is_org_member()` security definer, private storage policies for media bucket. Migrations apply cleanly from empty DB. |
| **Row Level Security (RLS) Isolation (Phase 1)** | **[A]** | Verified with PGlite (real PostgreSQL 16 WebAssembly engine) in `npm run test:db`: anon blocked, cross-tenant read/write blocked, role-based limits enforced (Owner/Admin/Editor/Viewer), client direct access to credentials barred (7/7 passed). |
| **Manifest Resolver Stored Procedure (Phase 1 & 4)** | **[A]** | PostgreSQL stored procedure `resolve_device_manifest(p_device_id)` computes active campaigns, time-window schedules, timezone alignment, priority ordering, device-beats-group precedence, and fallback playlist (4/4 passed). |
| **Authentication & App Shell (Phase 2)** | **[A]** | Email/password sign-up, login, sign-out, password reset via Supabase Auth SSR. Auto-provisioning of organization on sign-up. Route protection middleware. Responsive sidebar, top bar, toasts, confirm dialogs. |
| **Media Library & Uploads (Phase 3)** | **[A]** | Signed direct-to-storage upload URLs, 50MB cap, magic byte verification (MP4, WebM, JPEG, PNG, WebP), SSRF private/loopback URL blocking, safe website duration setting. Automated tests in `npm run test:media` passed (5/5). |
| **Instagram Media Item (Phase 3)** | **[B]** | Public Instagram post/reel URL validation and sandboxed embed player implemented; requires rights confirmation dialog. Marked **[B]** per Section 0 rule 11 because production display requires admin to supply a Meta Developer App Client Token for non-public reels. |
| **Playlists & Drag Reorder (Phase 4)** | **[A]** | Playlists CRUD, drag-and-drop item reordering (`dnd-kit`), duration config for images/websites, fit modes (`contain` vs `cover`), transition selector (`cut` vs `fade`). |
| **Campaign Scheduling & Target Matrix (Phase 4)** | **[A]** | Campaign builder with start/end datetimes, IANA timezone selector, priority weighting (P1-P100), device and group assignment matrix, draft/active/paused states, and live manifest resolver inspector tool. |
| **Device Pairing & Cryptographic Credentials (Phase 5)** | **[A]** | 6-character unambiguous alphanumeric pairing code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), SHA-256 code hashing, 15-minute countdown, rate limiting (max 5 attempts), HKDF recovery key derivation, 256-bit AES device secret. |
| **Device API Routes (Phase 5)** | **[A]** | Claim (`POST /api/v1/device/claim`), Manifest with ETag 304 (`GET /api/v1/device/manifest`), Heartbeat (`POST /api/v1/device/heartbeat`), Commands poll & ack (`/api/v1/device/commands`), Batch Events (`POST /api/v1/device/events`), Signed Media URL (`POST /api/v1/device/media-url`), Offline PIN Policy (`GET /api/v1/device/pin-policy`). Verified in `npm run test:device` (6/6). |
| **Android Playback Engine (Phase 6)** | **[A]** | Media3 ExoPlayer for seamless looping video (contain/crop), Coil image loader with crossfade, sandboxed secure WebView for websites and Instagram embeds. Offline fallback playlist and ready screen. |
| **Android Cache & Downloader (Phase 6)** | **[A]** | Content-addressable cache (`cache/<sha256>`), resumable downloads with `Range` header, temporary file streaming, post-download SHA-256 checksum verification, atomic rename, LRU eviction protecting active manifest assets. |
| **Android Offline Persistence & Telemetry (Phase 6)** | **[A]** | SQLite local database (`events_queue`, `playback_queue`, `manifest_cache`), 60s periodic heartbeat loop with truthful OS reporting, batched event and proof-of-play log sync. |
| **Android Secret Storage in KeyStore (Phase 6)** | **[A]** | Master key stored in `AndroidKeyStore` (AES-256-GCM), device credentials and recovery key encrypted at rest with AES/GCM/NoPadding. |
| **Android Kiosk Mode & Device Owner (Phase 7)** | **[C]** | Implementation complete in `KioskManager.kt` (`setLockTaskPackages`, `startLockTask`, `setKeyguardDisabled`, `setStatusBarDisabled`, persistent `CATEGORY_HOME`). Requires physical device or emulator provisioning via `adb shell dpm set-device-owner com.adscreen.player/.receivers.KioskDeviceAdminReceiver` (provisioning script created in `scripts/provision-device-owner.bat`). |
| **Truthful Kiosk Mode State Reporting (Phase 7)** | **[A]** | Truthful query against `ActivityManager.getLockTaskModeState() != LOCK_TASK_MODE_NONE`. Never claims locked unless Android OS confirms active lock mode. |
| **Offline PIN Exit & Lockout (Phase 7)** | **[A]** | Offline PBKDF2-HMAC-SHA256 (210,000 iterations), constant-time comparison, exponential lockout (30s, 60s, 120s up to 15m) after 5 failed attempts. Unit tested in `PlayerUnitTests.kt`. |
| **Emergency Recovery Code Algorithm (Phase 7)** | **[A]** | HMAC-SHA256(derived_recovery_key, counter_big_endian_8bytes) truncated to 8 decimal digits with counter window synchronization. Technician recovery modal in Web UI, verified in both Web & Android unit tests. |
| **Hidden Gesture Trigger (Phase 7)** | **[A]** | 5 corner taps within 3 seconds across 4 corner touch interceptors triggers Compose technician PIN unlock dialog. |
| **Crash Loop Safety Kill-Switch (Phase 7)** | **[A]** | 3 crashes within 60s bypasses auto-lock on the 4th launch to prevent device bricking. |
| **Remote Commands & Audit Log (Phase 8)** | **[A]** | Network command dispatch and live state tracking (`sync_now`, `pause`, `resume`, `clear_cache`, `enter_kiosk`, `exit_kiosk`, `reboot`, `revoke`). Real-time delivery and ack tracking in `/commands`. |
| **Proof-of-Play Analytics & CSV Export (Phase 8)** | **[A]** | Proof-of-play metrics aggregation, daily airtime breakdown, verified impressions, top broadcast leaderboard, and streaming CSV export. |
| **Security Hardening & CSP (Phase 9)** | **[A]** | Strict Content-Security-Policy, HSTS, X-Frame-Options SAMEORIGIN, nosniff, strict-origin-when-cross-origin referrer policy, camera/mic/geo disabled in `next.config.ts`. |
| **Windows / iOS Native Players** | **[D]** | Explicitly out of scope for Android-first MVP per Section 1 & 13. Shared REST/JSON backend is prepared for future native clients. |

---

## Test & Build Verification Record

All tests executed with actual output verified:

1. **Database RLS & Resolver Tests (`npm run test:db`):**
   - Result: `ALL PHASE 1 DATABASE, RLS & RESOLVER TESTS PASSED (11/11)`
   - Verified: Anonymous access blocked, cross-tenant isolation, role checks (owner/admin/editor/viewer), credential hiding, group & direct device precedence, fallback playlist.
2. **Web Media Safety Tests (`npm run test:media`):**
   - Result: `ALL PHASE 3 MEDIA VALIDATION TESTS PASSED (5/5)`
   - Verified: 50MB file size cap, MIME whitelist, magic byte spoofing detection, SSRF & private IP loopback defense, Instagram URL structure validation.
3. **Web Device API & Cryptography Tests (`npm run test:device`):**
   - Result: `ALL 6 DEVICE API & CRYPTO TESTS PASSED CLEANLY (6/6)`
   - Verified: SHA-256 hashing, constant-time equality check, HKDF per-device recovery key derivation, HMAC-SHA256 8-digit emergency recovery code calculation, PBKDF2 (210,000 iter) PIN hashing, ETag 304 match logic.
4. **Web Production Build (`npm run build`):**
   - Result: `Compiled successfully in 2.5s`, generated 28 static and server-rendered App Router routes.
5. **Android Unit Tests (`.\gradlew.bat testDebugUnitTest`):**
   - Result: `BUILD SUCCESSFUL in 9s`, 24 actionable tasks executed; `PlayerUnitTests` and `PlaceholderTest` passed 100%.
6. **Android Debug APK Assembly (`.\gradlew.bat assembleDebug`):**
   - Result: `BUILD SUCCESSFUL in 14s`, output APK generated at `apps/android/app/build/outputs/apk/debug/app-debug.apk` (15.0 MB).
7. **Live Next.js Dev Server:**
   - Active on `http://localhost:3000` (Daemon task running).
