# AdScreen Platform — Full Project Report

**Date:** 2026-11-12
**Scope:** Full repository review: `apps/web`, `apps/landing`, `apps/android`, `apps/windows-player`, `supabase`, `scripts`, `tests`, CI.
**Method:** Static code review + execution of the existing test suites, typecheck and production build. No code was modified during this review.
**Baseline commit:** `3d789fb` (working tree has substantial uncommitted changes; reviewed as-is on disk).

---

## 1. Executive Summary

AdScreen is a multi-tenant digital-signage SaaS with four client surfaces and one Supabase backend:

- **Web app** (`apps/web`) — Next.js 15 App Router. Contains **two generations** of UI: an older full dashboard (`/dashboard`, `/devices`, `/media`, …) and a newer commercial portal (`/admin`, `/client`, `/player`).
- **Android player** (`apps/android`) — Kotlin/Compose kiosk app (16 Kotlin files).
- **Windows player** (`apps/windows-player`) — Electron wrapper that loads the web `/player` route.
- **Landing page** (`apps/landing`) — Next.js static-export marketing site with a lead-capture form.
- **Backend** — Supabase (Postgres + RLS + Storage + one Edge Function) plus 15 Next.js Route Handlers.

**Overall assessment:** the product is a strong, good-looking **prototype/demo**, roughly **55–65% of a sellable product**. The UI and database schema are largely built, but the **device backend is not production-functional**. The most important finding is that the Android app’s entire API surface (`/api/v1/device/*`) uses the Supabase **anon** client against tables whose RLS policies grant no access, so pairing, PIN policy, heartbeat commands, media URLs and telemetry fail against a real Supabase instance. Several additional blockers (pairing-code length mismatch, wrong default server URL, manifest field-name mismatch, emergency unlock hardcoded to `false`) mean the Android player cannot work end-to-end as shipped.

Verification results on this machine:

| Check | Result |
|---|---|
| `npm run test:db` | 11/11 pass (but only migrations 1–2 applied) |
| `npm --prefix apps/web run test` | media 5/5, device 6/6 pass |
| `npm --prefix apps/web run typecheck` | pass |
| `npm --prefix apps/web run build` | pass, 25 routes |
| `pnpm` availability | **not installed**; root scripts and CI depend on it |
| E2E / Playwright | not runnable as documented (hardcoded creds, absolute path) |

**Bottom line:** do not ship to paying customers yet. The critical path is backend correctness for device provisioning/playback (P0), security hardening (P0/P1), then commercial features (billing, email, admin API) (P2).

---

## 2. Repository Inventory

```
D:\Add APK
├─ apps/
│  ├─ web/                 Next.js 15 SaaS app (admin, client, player, legacy dashboard)
│  ├─ landing/             Next.js static marketing site (untracked)
│  ├─ android/             Kotlin/Compose player
│  └─ windows-player/      Electron wrapper
├─ supabase/
│  ├─ migrations/          4 SQL migrations
│  ├─ functions/lead/      Edge Function (not wired up)
│  ├─ tests/run_tests.mjs  PGlite migration tests
│  ├─ full_schema.sql, seed.sql, config.toml
├─ scripts/                DB/provisioning/verification scripts
├─ tests/                  standalone Node media test
├─ tools/                  screenshot/QA/packaging utilities
├─ qa/                     captured screenshots + verification summary
├─ docs/                   architecture, deployment, security, testing, runbook
├─ dist/                   packaged Windows build
└─ .github/workflows/ci.yml
```

Measured size:

| Metric | Count |
|---|---|
| Next.js API route handlers | 15 |
| Next.js pages | 24 |
| SQL migrations | 4 |
| Web TS/TSX source files | 85 |
| Landing TS/TSX source files | 22 |
| Kotlin source files | 16 |

Tech stack: Next.js 15 (App Router, Server Actions), React 19, TypeScript, Tailwind, Supabase JS + SSR, Zod, PGlite (tests), Kotlin + Compose + Media3/ExoPlayer, Electron, Playwright (documented but broken).

---

## 3. What Exists and Works

### 3.1 Marketing site (`apps/landing`)

- Hero, feature sections, pricing/CTA, contact/lead form, responsive layout, brand system.
- Static export configured (`output: "export"`).
- **Caveat:** because of static export, `apps/landing/src/app/api/leads/route.ts` cannot run in production. The form has no working backend unless proxied to `supabase/functions/lead`, which currently is not wired in.

### 3.2 Authentication and accounts (`apps/web/src/app/auth/actions.ts`)

- Email/password sign-in and sign-up via Supabase Auth.
- Role resolution (`super_admin`, `client_admin`, `client_viewer`, etc.) and portal redirects.
- Client provisioning: creates org, membership, and initial records.
- Suspend / reactivate / delete client operations.
- In-memory rate limiting on sensitive actions (works single-instance only; resets on deploy).
- Password reset flow pages exist.

### 3.3 Admin portal (`/admin`)

- Client (organization) list, create, suspend/reactivate, delete.
- Device list, device detail, pairing-code generation, remote commands.
- Media library and per-org quotas.
- Audit-log display and org-level metrics.
- Strict role gate relative to the legacy dashboard (admin routes check `super_admin`).

### 3.4 Client portal (`/client`)

- Organization-scoped dashboard: devices, media, playlists/loops, playback state.
- Pairing-code generation (`XXXX-XXXX`, 8 chars) and device claim flow.
- Media upload to Supabase Storage with validation.
- Playback controls (play/pause/restart) and device revocation.
- Org scoping enforced via `saas-store` helpers on most reads.

### 3.5 Web kiosk player (`/player`)

- Pairing screen, credential persistence, heartbeat loop, command polling, fullscreen playback.
- IndexedDB credential vault with AES-GCM, localStorage fallback (`src/lib/device/player-store.ts`).
- Handles manifest items, image/video playback, offline-ish caching of credentials.
- **Caveats:** relies on `/api/v1/player/*`, which re-implements manifest logic and cannot emergency-unlock (see §5.3).

### 3.6 Windows player (`apps/windows-player`)

- Electron `BrowserWindow` loading the hosted `/player` route, kiosk/fullscreen behavior.
- Packaged artifact present in `dist/AdScreen-Windows-Player` and `tools/AdScreen-Windows-Player.zip`.
- **Caveats:** no offline cache, no native secure pairing, no IPC command channel, `Ctrl+Shift+K` locally exits kiosk.

### 3.7 Android player (`apps/android`)

- Compose UI: pairing screen, player screen, settings/PIN screens.
- Media3/ExoPlayer playback, boot receiver, kiosk/device-owner provisioning scripts.
- Device API client for claim/manifest/heartbeat/commands/events/media-url/pin-policy.
- **Caveats:** the API client is pointed at the wrong host and targets broken endpoints; manifest model does not match server payload; pairing input caps at 6 characters (see §5).

### 3.8 Legacy dashboard suite (`(dashboard)` group)

- `/dashboard`, `/devices`, `/devices/[id]`, `/devices/new`, `/media`, `/playlists`, `/campaigns`, `/analytics`, `/commands`, `/settings/*`.
- Functional against the older schema path and useful as an internal tool.
- **Caveats:** protected only by layout auth, not by role; super admins entering it auto-provision a personal org. It overlaps/conflicts conceptually with `/admin` and `/client`.

### 3.9 Database (`supabase/migrations`)

Migration 1 (`20261102000001_initial_schema.sql`) defines the authoritative model:

- Enums including `command_type`, `device_status`, `media_kind`, roles.
- Tables: organizations, memberships/profiles, devices, device_credentials, device_pin_policies, device_events, device_commands, pairing_codes, media, playlists, playlist_items, campaigns, schedules, audit_logs, etc.
- RLS policies for tenant-scoped tables.

Migration 2 (`20261102000002_manifest_resolver_and_storage.sql`):

- `resolve_device_manifest()` stored procedure (timezone/daily windows, priority, group precedence).
- Storage buckets/policies for media.

Migration 3 (`20261103000001_leads_table.sql`): landing leads table + check constraint (contains encoding corruption, §7.2).

Migration 4 (`20261106000001_player_security_and_rls.sql`): player-security policies (not exercised by tests).

**Important:** `command_type` does **not** include `start` or `stop`. Manifest resolver emits `duration_seconds`, `fit`, `media_id`; Android expects `duration_ms`, `fit_mode`, `order_index`.

### 3.10 API surface (15 routes)

| Route | Purpose | State |
|---|---|---|
| `POST /api/v1/device/claim` | Claim pairing code, issue credentials | Broken under RLS |
| `GET /api/v1/device/manifest` | Device manifest | Broken under RLS |
| `POST /api/v1/device/heartbeat` | Status + command delivery | Broken; returns `kiosk_desired: undefined` |
| `GET /api/v1/device/commands` | Poll commands | Broken under RLS |
| `POST /api/v1/device/commands/[id]/ack` | Ack command | Broken; writes `event_type` to `device_events.kind` |
| `POST /api/v1/device/events` | Telemetry | Broken under RLS |
| `POST /api/v1/device/media-url` | Signed media URL | Broken under RLS |
| `GET /api/v1/device/pin-policy` | PIN policy | Broken under RLS |
| `POST /api/v1/player/pair` | Web/Windows pairing | Works via service role |
| `GET /api/v1/player/manifest` | Player manifest | Duplicates resolver, reduced logic |
| `GET /api/v1/player/items` | Playlist items | Re-exported by manifest route |
| `POST /api/v1/player/heartbeat` | Web player heartbeat | Partial |
| `POST /api/v1/player/commands/ack` | Web player ack | Partial |
| `POST /api/v1/player/emergency-unlock` | PIN emergency unlock | **Always fails** (`isValid` hardcoded false) |
| `POST /api/leads` (landing) | Lead capture | Non-functional under static export |

---

## 4. What Is Missing (Product Level)

### 4.1 Commercial / SaaS operations

- **Billing & subscriptions:** no Stripe/Paddle integration, no plans, no invoices, no dunning, no seat/device quota enforcement tied to a paid plan. Quotas exist structurally but are not commercially enforced.
- **Email delivery:** no transactional email provider (invites, password reset branding, receipts, alerts). Auth emails rely entirely on Supabase defaults.
- **Admin API:** middleware references `/api/admin/*`, but no such routes exist. Admin operations run through Server Actions only.
- **Notifications:** no email/push/in-app notification system for offline devices, failed uploads, quota breaches.
- **Analytics export / scheduled reports:** dashboards exist, but no CSV/PDF export, no scheduled email reports.
- **Audit-log UI completeness:** logs are written for some actions only; several mutations (revoke/delete/finalize upload) omit audit entries.

### 4.2 Player / device backend

- **FCM push:** architecture/deployment docs claim FCM, `devices.fcm_token` exists, but there is no token-registration endpoint, no server send path, and no Firebase dependency in the Android app. Command delivery is polling-only.
- **Reliable telemetry:** `device_events` writes fail from the ack route (wrong column name), so playback-proof-of-play data is unreliable.
- **Manifest parity:** two implementations (SQL resolver vs. `/api/v1/player/manifest`), producing different fields and ignoring timezone/daily windows/priority/group precedence in the web path.
- **Signed media URLs for Android:** route exists but is unusable under RLS.
- **OTA/version management:** no app-version endpoint, no forced-update flow, no APK distribution channel beyond a static link.
- **Remote screenshot / proof-of-play:** not implemented.

### 4.3 Windows player

- No offline media cache.
- No native pairing/key storage.
- No IPC command channel or auto-update.
- Kiosk exit shortcut is not disabled.

### 4.4 Landing

- Lead API cannot run on static hosting; Edge Function exists but is unwired.
- No consent/privacy handling, no spam protection (captcha/rate limit), no CRM webhook.
- Encoding corruption breaks the “Café or restaurant” option (§7.2).

---

## 5. Backend Gaps (Detailed)

### 5.1 P0 — Device API uses anon client against RLS-protected tables

All `apps/web/src/app/api/v1/device/*` handlers call `createClient()` (anon key, RLS enforced). The tables they touch — `pairing_codes`, `device_credentials`, `device_pin_policies`, `device_events`, `device_commands` — have **no anon/authenticated policies**; only service-role access works. Consequences:

- Android claim/pairing fails.
- PIN policy fetch fails → kiosk lock behavior undefined.
- Heartbeat cannot read `device_commands` → remote commands never delivered.
- Media URL signing fails → playback cannot fetch media.
- Events/telemetry inserts fail.

**Fix:** either (a) move all device routes to a service-role client with strict device-token authentication and org scoping, or (b) add narrowly scoped RLS policies keyed on a verified device JWT. Option (a) is faster and safer if every handler validates the device credential and scopes queries by `device_id` + `org_id`. Add rate limiting and replay protection per device.

### 5.2 P0 — Pairing-code length mismatch

- Client portal generates 8-character codes (`XXXX-XXXX`).
- `PairingScreen.kt` caps input at 6 characters.

Result: the primary pairing flow cannot succeed. Normalize on one format (recommend 8 chars with dash, auto-inserted) and update UI + validation + tests.

### 5.3 P0 — Emergency unlock can never succeed

`apps/web/src/app/api/v1/player/emergency-unlock/route.ts`:

```ts
const isValid = pinPolicy && pinPolicy.pin_hash ? false : false;
```

Both branches are `false`. Implement real PIN verification (hash compare, attempt counter, lockout, audit log) and remove the hardcoded value.

### 5.4 P0 — Android default server URL points at Supabase

`DEFAULT_SERVER_URL = "http://10.0.2.2:54321"` targets the Supabase API port, not the Next.js app (`:3000`). Point it at the web API base, make it configurable at build time, and document the emulator/device host mapping.

### 5.5 P1 — Manifest contract mismatch

SQL resolver returns `duration_seconds`, `fit`, `media_id`. Android models parse `duration_ms`, `fit_mode`, `order_index`. Durations and fit mode are silently ignored; ordering may be wrong. Define one canonical JSON schema (shared types or OpenAPI), make the SQL resolver the single source of truth, and delete the duplicate `/player/manifest` logic.

### 5.6 P1 — Heartbeat response bug

`/api/v1/device/heartbeat` returns `kiosk_desired: updatePayload.kiosk_desired`, which is always `undefined` because it is not part of the update payload. This can be serialized as `false`/missing, causing the player to exit kiosk mode incorrectly. Read the authoritative device row after update.

### 5.7 P1 — Command enum and client actions

- `controlClientPlaybackAction` inserts `"stop"`, which is not in `command_type`.
- `"start"` is also absent and is mapped to `enter_kiosk`.
- Result: the client Stop button errors; semantics of start/stop are muddled.

**Fix:** extend the enum (`play`, `pause`, `stop`, `restart`, `enter_kiosk`, …) via migration, then align Server Actions and Android/web command handlers.

### 5.8 P1 — Ack route writes the wrong column

`device/commands/[id]/ack` inserts `event_type` into `device_events`, but the column is `kind` and `idempotency_key` is required. The write fails silently, so command acknowledgements and telemetry are lost. Fix the insert and add a test asserting the ack row exists.

### 5.9 P1 — Player API duplicates manifest logic

`/api/v1/player/items` and `/api/v1/player/manifest` re-implement manifest assembly in TypeScript, bypassing `resolve_device_manifest()`. They ignore timezone/daily windows, priority, and group precedence, so web/Windows players can show different content than Android. Route both through the stored procedure (or a single shared service).

### 5.10 P2 — Missing backend services

- No `/api/admin/*` despite middleware guarding it.
- No payment webhooks/subscription tables.
- No email service integration.
- No FCM token registration/send.
- No notification/alerting pipeline.
- No export/report scheduler.
- No lead ingestion path for the landing page.

---

## 6. Security Findings

| # | Severity | Finding | Location |
|---|---|---|---|
| S1 | Critical | Device API uses anon key on RLS-closed tables; either broken or, if policies were added loosely, an auth bypass risk | `api/v1/device/*` |
| S2 | Critical | Emergency unlock hardcoded to fail (availability) and PIN verification absent | `api/v1/player/emergency-unlock/route.ts` |
| S3 | High | `removeMediaFromStandeeLoop` uses service role with raw IDs and no explicit org check → potential IDOR | `app/media/actions.ts` / related |
| S4 | High | `revokeDevice`, `deleteDevice`, `finalizeMediaUpload` rely on implicit session/RLS and lack explicit auth + org assertions | `app/devices/actions.ts`, `app/media/actions.ts` |
| S5 | High | Legacy `(dashboard)` routes check authentication only, not role; super admin auto-provisions a personal org on entry | `app/(dashboard)/layout.tsx` |
| S6 | Medium | In-memory rate limiting resets on deploy and is per-instance | `app/auth/actions.ts` |
| S7 | Medium | Command ack silently fails (integrity/logging gap) | `api/v1/device/commands/[id]/ack/route.ts` |
| S8 | Medium | Player credentials fall back to localStorage (no encryption) | `lib/device/player-store.ts` |
| S9 | Medium | Windows `Ctrl+Shift+K` exits kiosk; no secure native key storage | `apps/windows-player` |
| S10 | Low | Lead endpoint has no captcha/rate limit/consent | `apps/landing/src/app/api/leads` |
| S11 | Low | Audit logging is partial; destructive actions can be unlogged | multiple actions |

Recommended hardening: central `requireRole()` / `requireOrgScope()` helpers used by every Server Action and Route Handler; service-role usage isolated behind validated device/session context; per-device tokens with rotation; rate limiting moved to a shared store (Upstash/Postgres); audit every mutation.

---

## 7. Data Model & Migration Issues

### 7.1 Test coverage gaps

`supabase/tests/run_tests.mjs` applies **only migrations 1 and 2** to PGlite. Migration 3 (leads) and migration 4 (player security/RLS) are never validated. Because PGlite does not reproduce full Supabase RLS/auth behavior, even the passing 11/11 does not prove production correctness.

### 7.2 Leads encoding corruption

Migration 3 contains `'CafAc or restaurant'` while the app submits `"Café or restaurant"`. The check constraint rejects the option. Fix the literal (and re-check the file for other mojibake).

### 7.3 Enum vs. application drift

`command_type` lacks `start`/`stop` used by the client portal. Any new command must be added by migration and mirrored in both players; otherwise inserts fail at runtime.

### 7.4 Manifest field drift

SQL output (`duration_seconds`, `fit`, `media_id`) vs. Android (`duration_ms`, `fit_mode`, `order_index`) vs. web player assumptions. Needs one schema contract.

### 7.5 Dual-generation schema usage

The legacy dashboard and the commercial portals read the same tables through different helpers and access patterns. Some legacy paths assume older columns/shape. Consolidate on `saas-store.ts` + a single service layer.

---

## 8. Testing, CI and Tooling

### What passes
- DB migration tests: 11/11 (migrations 1–2 only).
- Web unit tests: media 5/5, device 6/6.
- Typecheck: pass.
- Production build: pass (25 routes).

### Gaps
- **No E2E** in CI. Documented Playwright suite uses hardcoded local credentials and an absolute Gemini path; `pnpm test:e2e` referenced in docs does not exist.
- **No Android instrumented tests** in CI beyond unit tests; debug APK only, no release signing/verification.
- **No Windows packaging test** in CI.
- **No security scanning** (dependency audit, secret scan, SAST).
- **No migration validation** for migrations 3–4, no shadow DB / `supabase db diff` check.
- **pnpm missing locally**, no `pnpm-lock.yaml`, yet root scripts and CI assume pnpm → local/CI reproducibility risk.
- CI builds web with placeholder Supabase env, so build success does not validate real config.

Recommended CI: install pnpm via corepack + commit lockfile; run lint, typecheck, unit, DB tests for **all** migrations, Playwright against a seeded local Supabase, Android release build, Electron package smoke test, `npm audit`/secret scan, and a migration dry-run.

---

## 9. Documentation Accuracy

`README.md`, `docs/FEATURE_STATUS.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`, `docs/ARCHITECTURE.md` overstate completeness:

- “100% passed” Playwright claim is not reproducible.
- FCM push is described but absent.
- `device-api` edge function is referenced but does not exist.
- `pnpm test:e2e` is referenced but undefined.
- Feature status table marks areas complete that are broken under RLS (device pairing, commands, telemetry).
- Landing lead flow is described as working but cannot run under static export.

Docs should be regenerated from the actual route/feature inventory, with a “known limitations” section.

---

## 10. Prioritized Roadmap to Finish

### P0 — Make the product actually work (1–2 weeks)

1. **Fix device backend auth.** Convert all `/api/v1/device/*` handlers to service-role with strict device-token validation and `org_id` scoping. Add integration tests against a real Supabase instance.
2. **Fix pairing end-to-end.** Normalize code format (8 chars), update `PairingScreen.kt`, verify claim → credential issuance → first manifest.
3. **Fix Android base URL** and make it configurable; verify against emulator and physical device.
4. **Fix manifest contract.** One schema, one resolver; update Android models; add contract test.
5. **Implement emergency unlock** with real PIN verification, attempts, lockout, audit.
6. **Fix command flow:** extend `command_type`, fix ack column (`kind` + `idempotency_key`), fix heartbeat `kiosk_desired`.
7. **Fix leads:** repair the encoding literal; wire landing form to the Edge Function or a hosted API.

**Exit criteria:** Android pairs, receives manifest, plays media, reports heartbeat, accepts play/pause/stop, and acks commands against a production-like Supabase.

### P1 — Security and correctness (1–2 weeks)

8. Add centralized `requireRole` / `requireOrgScope`; apply to every Server Action (revoke/delete/finalize/remove-from-loop).
9. Lock down legacy `(dashboard)` routes by role; stop auto-provisioning orgs on admin entry.
10. Move rate limiting to a shared store; add audit logs for all mutations.
11. Unify web/Windows player onto the SQL resolver; remove duplicate logic.
12. Encrypt Windows credentials natively; disable kiosk-exit shortcut in production builds.
13. Add migration 3–4 tests and RLS policy tests.

**Exit criteria:** no IDOR/auth gaps in reviewed actions; one manifest source of truth; audit coverage on destructive operations.

### P2 — Commercial completeness (3–6 weeks)

14. Billing/subscriptions (Stripe), plan-based device/storage quotas, invoices, webhooks.
15. Transactional email (invites, resets, receipts, offline alerts).
16. `/api/admin/*` API + notifications/alerting.
17. Analytics export and scheduled reports.
18. FCM push (token registration + send) or explicitly drop it from docs.
19. Windows auto-update + offline cache; Android release signing + update channel.
20. Full CI: pnpm lockfile, all-migration DB tests, Playwright E2E, release builds, security scans.
21. Rewrite docs to match reality; add known-limitations and runbooks.

---

## 11. File-Level Reference Index

**Backend / API**
- `apps/web/src/app/api/v1/device/*/route.ts` — broken anon-client device API (P0).
- `apps/web/src/app/api/v1/player/emergency-unlock/route.ts` — hardcoded `false` (P0).
- `apps/web/src/app/api/v1/player/manifest/route.ts`, `items/route.ts` — duplicated manifest logic.
- `apps/web/src/app/api/v1/player/pair/route.ts` — working service-role pairing.

**Server Actions**
- `apps/web/src/app/auth/actions.ts` — roles, provisioning, in-memory rate limit.
- `apps/web/src/app/client/actions.ts` — client pairing/upload/playback; invalid `"stop"` command.
- `apps/web/src/app/devices/actions.ts` — commands, revoke, recovery; mixed access patterns.
- `apps/web/src/app/media/actions.ts` — upload finalize, loop removal (IDOR risk).

**Data layer**
- `apps/web/src/lib/db/saas-store.ts` — org scoping, pairing codes, audit logs.
- `apps/web/src/lib/device/player-store.ts` — IndexedDB AES-GCM + localStorage fallback.

**Players**
- `apps/web/src/app/player/page.tsx` — web kiosk player.
- `apps/android/.../DeviceApiClient.kt` — broken device endpoints.
- `apps/android/.../Models.kt` — manifest field mismatch.
- `apps/android/.../PairingScreen.kt` — 6-char limit.
- `apps/windows-player/*` — Electron wrapper.

**Database**
- `supabase/migrations/20261102000001_initial_schema.sql` — schema/enums/RLS (no `start`/`stop`).
- `supabase/migrations/20261102000002_manifest_resolver_and_storage.sql` — resolver field names.
- `supabase/migrations/20261103000001_leads_table.sql` — mojibake check value.
- `supabase/migrations/20261106000001_player_security_and_rls.sql` — untested.
- `supabase/tests/run_tests.mjs` — applies migrations 1–2 only.

**Landing**
- `apps/landing/src/app/api/leads/route.ts` — incompatible with `output: "export"`.
- `apps/landing/next.config.ts` — static export.
- `supabase/functions/lead/index.ts` — unwired Edge Function.

**CI / docs**
- `.github/workflows/ci.yml` — no E2E, partial migrations.
- `README.md`, `docs/FEATURE_STATUS.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md` — overstate status.

---

*End of report.*
