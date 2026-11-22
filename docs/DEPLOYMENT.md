# Deployment Guide - AdScreen Platform

## 1. Architecture Deployment Overview

AdScreen Platform comprises:
1. **Next.js Web Application:** Deployed to Vercel, Cloudflare Pages, or Docker container.
2. **Supabase Database & Edge Functions:** Hosted on Supabase Cloud or self-hosted Supabase.
3. **Android Player APK:** Built via CI/CD, distributed via direct download / MDM QR code.

---

## 2. Supabase Setup & Migrations

1. Link to your remote Supabase project:
   ```bash
   supabase link --project-ref <your-project-ref>
   ```
2. Apply versioned schema migrations:
   ```bash
   supabase db push
   ```
3. Deploy Edge Functions:
   ```bash
   supabase functions deploy device-api
   ```
4. Set production secrets in Supabase Edge Functions:
   ```bash
   supabase secrets set RECOVERY_MASTER_SECRET=<64-char-hex>
   supabase secrets set FCM_SERVICE_ACCOUNT_JSON='{...}'
   ```

---

## 3. Web Dashboard Production Build

```bash
cd apps/web
pnpm build
```
Set environment variables on your hosting provider:
- `NEXT_PUBLIC_APP_NAME="AdScreen Platform"`
- `NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY=<public-anon-key>`
- `SUPABASE_SERVICE_ROLE_KEY=<private-service-role-key>` (Server-only)
- `RECOVERY_MASTER_SECRET=<64-char-hex>` (Server-only)

---

## 4. Android Production Release

1. Generate an upload keystore (outside git repository):
   ```bash
   keytool -genkey -v -keystore adscreen-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias adscreen
   ```
2. Export the keystore as base64 and configure these CI/CD secrets:
   - `ADSCREEN_KEYSTORE_BASE64=<base64-of-adscreen-release.jks>`
   - `ADSCREEN_KEYSTORE_PASSWORD=<store-password>`
   - `ADSCREEN_KEY_ALIAS=adscreen`
   - `ADSCREEN_KEY_PASSWORD=<key-password>`
3. Build signed release APK locally or in CI:
   ```bash
   cd apps/android
   ADSCREEN_KEYSTORE_FILE=/secure/path/adscreen-release.jks \
   ADSCREEN_KEYSTORE_PASSWORD=<store-password> \
   ADSCREEN_KEY_ALIAS=adscreen \
   ADSCREEN_KEY_PASSWORD=<key-password> \
   ./gradlew assembleRelease
   ```
   Gradle reads signing material only from environment variables; no keystore file is committed.
4. Verify release signing. CI requires the full SHA-256 certificate fingerprint
   `B2:50:D6:35:8E:8F:E8:DB:AF:B4:00:0D:77:0F:77:3B:A2:AD:91:52:24:1B:7F:CF:9C:45:0C:8F:55:F0:E7:03`:
   ```bash
   apksigner verify --print-certs apps/android/app/build/outputs/apk/release/app-release.apk
   ```
