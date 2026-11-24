# Changelog

All notable changes to AdScreen Platform are documented here.

## [Unreleased] - 2026-11-24

### Security

- Removed self-service `user_metadata.role` / `platform_role` authorization.
  Platform roles and account status now come only from service-controlled
  `app_metadata`.
- Added a migration that rewrites `public.is_super_admin()` to ignore
  `user_metadata`, backfills legacy roles, and sets `devices.kiosk_desired`
  default to `true`.
- Added web unit and database regression tests for `user_metadata` self-escalation.
- Made `SUPABASE_SERVICE_ROLE_KEY` and `RECOVERY_MASTER_SECRET` fail closed;
  removed all zero-value and anon-key fallbacks.
- Stopped returning PIN salt/hash from `pin-policy`; added authenticated
  server-side Exit PIN verification.
- Consolidated legacy player pairing into the atomic `device/claim` flow and
  blocked revoked/suspended/over-quota re-enrollment.
- Scoped `device/media-url` to organization-owned `media_id` values.

### Android

- Cleared telemetry queues on unpair and re-pair.
- Guarded idle/heartbeat pipeline jobs against duplicates.
- Protected active cache files from hard-cap eviction and surfaced quota warnings.
- Removed duplicate legacy playback logging and quarantined rejected impression IDs.
- Guarded Wi-Fi lock acquisition, moved silent APK streaming to `Dispatchers.IO`,
  and reset the silent-update flag in `finally`.

### Operations

- CI uses Node 24 with reproducible npm frozen installs.
- Android release signing is limited to trusted pushes/tags.
- Added `GET /api/health`, `LICENSE`, `SECURITY.md`, `CODEOWNERS`, and this changelog.
- OTA dispatch and screen pinning remain intentionally paused for version testing.
