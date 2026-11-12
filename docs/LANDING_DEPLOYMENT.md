# Landing Page Deployment & Hosting Guide

## 1. Hosting Provider Analysis (Free Tiers & Commercial Terms)

When deploying a commercial marketing landing page for a business/SaaS product:

### Recommendation 1: Cloudflare Pages (Recommended Default)
- **Commercial Use Allowed on Free Tier:** Yes. Cloudflare's standard terms permit commercial marketing and static asset delivery on the free tier.
- **Bandwidth / Egress:** Unlimited free bandwidth.
- **Builds:** 500 builds/month included free.
- **Custom Domains:** Up to 100 custom domains per project, with free automatic SSL/TLS certificates.
- **Apex Domain DNS:** Built-in CNAME flattening allows binding both apex `example.com` and `www.example.com` effortlessly.
- **Security Headers:** Configured via simple `public/_headers` file (automatically placed into `out/_headers` on build).

### Recommendation 2: Netlify
- **Commercial Use Allowed on Free Tier:** Yes, permitted for small commercial sites within limits.
- **Bandwidth / Egress:** 100 GB/month included free.
- **Build Minutes:** 300 minutes/month included free.
- **Custom Domains:** Supported with Let's Encrypt SSL.
- **Security Headers:** Configured via `netlify.toml` or `public/_headers`.

### Why Not Vercel Hobby?
- **Vercel Hobby Terms:** Strictly non-commercial and personal projects only (per Section 2.1 of Vercel Terms of Service). Using Vercel Hobby for a commercial digital advertising platform or lead generation page violates their terms of service, requiring their $20/month/user Pro tier.

---

## 2. Static Build Configuration

The landing page (`apps/landing`) is configured as a fully static application:
- `next.config.ts`: `output: 'export'` and `images: { unoptimized: true }`.
- Build command: `npm run build`
- Output directory: `out` (inside `apps/landing`)

### Build & Export Steps
```bash
cd apps/landing
npm install
npm run build
```
The resulting `apps/landing/out` folder contains 100% static HTML, CSS, JS, SVG, and media files, deployable to any static host, CDN, or object store bucket without requiring Node.js at runtime.

---

## 3. Deployment Steps

### Option A: Deploy to Cloudflare Pages (Direct Git or Wrangler CLI)

#### Via Cloudflare Dashboard (Continuous Deployment):
1. Push this repository to GitHub or GitLab.
2. In Cloudflare Dashboard, go to **Workers & Pages** > **Create application** > **Pages** > **Connect to Git**.
3. Select the repository.
4. Set Build Settings:
   - **Framework preset:** Next.js (Static HTML Export)
   - **Root directory:** `apps/landing`
   - **Build command:** `npm run build`
   - **Build output directory:** `out`
5. Click **Save and Deploy**.

#### Via Wrangler CLI (Manual / CI Script):
```bash
npx wrangler pages deploy apps/landing/out --project-name=adscreen-landing
```

### Option B: Deploy to Netlify

#### Via Netlify CLI:
```bash
cd apps/landing
npx netlify deploy --prod --dir=out
```

---

## 4. Custom Domain & DNS Setup

To connect your custom domain (e.g., `adscreen.com`):

1. **Apex Domain (`adscreen.com`):**
   - Cloudflare Pages: Point apex A records or CNAME (via Cloudflare DNS CNAME flattening) to `<project-name>.pages.dev`.
   - Other DNS providers: Set A records to Cloudflare Pages IP addresses (`192.0.2.1` or as specified in dashboard).
2. **Subdomain / WWW (`www.adscreen.com`):**
   - Add CNAME record: `www` pointing to `<project-name>.pages.dev`.
3. **SSL Certificate:**
   - Both Cloudflare Pages and Netlify issue and renew free SSL certificates automatically upon DNS verification.

---

## 5. Security Headers & CSP

For Cloudflare Pages and Netlify, place a `_headers` file in `apps/landing/public/_headers` so it exports into `out/_headers`:

```http
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' https://*.supabase.co; font-src 'self'; frame-ancestors 'none';
```

---

## 6. Updating Releases & APK Files

When a new Android APK is released:
1. Copy or build signed APK (`app-release.apk`).
2. Run release script:
   ```bash
   node tools/release/publish-apk.mjs --apk="apps/android/app/build/outputs/apk/release/app-release.apk" --url="https://github.com/<org>/<repo>/releases/download/v1.0.0/app-release.apk"
   ```
3. The script recalculates SHA-256 and byte size, updating `apps/landing/public/downloads/latest.json`.
4. Trigger a static rebuild and deployment. The download card will immediately reflect the new release version, verified size, and SHA-256 hash.
