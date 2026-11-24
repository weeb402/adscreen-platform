# Security Policy

## Supported versions

Security fixes are applied to the `master` branch and the latest deployed
production release. Older APK versions are not maintained.

## Reporting a vulnerability

Do **not** open a public GitHub issue for security problems. Email the
maintainers through the contact channel listed in your handover package with:

- affected component (`apps/web`, `apps/android`, `supabase`, CI)
- reproduction steps and impact
- version/commit SHA
- any logs or screenshots with secrets redacted

Please allow 72 hours for an initial response. We will coordinate disclosure
after a fix is deployed.

## Secret handling

- Never commit `.env.local`, keystores (`*.jks`), or service-role credentials.
- `.env.example` contains blank placeholders only.
- `SUPABASE_SERVICE_ROLE_KEY` and `RECOVERY_MASTER_SECRET` are server-only and
  fail closed when missing.
- Platform authorization reads only server-controlled `app_metadata`.
  `user_metadata` is self-service and is never trusted for roles/status.

## Device enrollment

- Pairing codes are single-use and consumed atomically.
- Revoked devices, suspended plans, and over-quota organizations cannot enroll.
- PIN hashes and salts are never returned to a player. Exit PINs are verified
  server-side by an authenticated device endpoint.
- The offline eight-digit emergency recovery flow remains available for
  technician access when the network is unavailable.

## Intentional test pauses

`TODO(RE-ENABLE-OTA)` and `TODO(RE-ENABLE-KIOSK-PINNING)` markers are
intentionally commented out for multi-version APK testing. Do not re-enable
them until manual version testing is complete.
