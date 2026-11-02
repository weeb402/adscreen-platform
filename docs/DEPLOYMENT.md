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
2. Build signed release APK:
   ```bash
   cd apps/android
   ./gradlew assembleRelease
   ```
3. Verify release signing:
   ```bash
   apksigner verify --verbose apps/android/app/build/outputs/apk/release/app-release.apk
   ```
