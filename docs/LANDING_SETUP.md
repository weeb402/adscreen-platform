# Landing Page & Marketing Assets Setup Guide

## Architecture Overview
The landing page (`apps/landing`) is built as a static Next.js App Router application with zero backend runtime dependencies (`output: 'export'`). It is styled using the high-impact red/white/black design system extracted from the reference sheet and features code-generated product videos.

## Directory Structure
```
apps/landing/
├── public/
│   ├── downloads/
│   │   └── latest.json       # APK release metadata (version, sha256, url)
│   ├── video/                # Code-generated product MP4s, WebMs, and posters
│   └── icon.svg              # Brand icon
├── src/
│   ├── app/
│   │   ├── globals.css       # Core color tokens (--red, --white, --black, etc.)
│   │   ├── layout.tsx        # Next/font self-hosted Archivo & DM Sans
│   │   ├── page.tsx          # Full single-page marketing landing page
│   │   ├── privacy/          # Draft privacy policy for lead capture
│   │   └── terms/            # Draft terms of service
│   ├── components/           # Motion-enhanced landing components
│   ├── content/
│   │   └── site.ts           # Central typed content repository (English first)
│   └── config.ts             # APP_NAME and global site parameters
tools/
├── release/
│   └── publish-apk.mjs       # Computes checksums and updates latest.json
└── video/
    ├── scenes/               # Deterministic HTML/Canvas/SVG animation scenes
    └── render.mjs            # Playwright frame capture + ffmpeg encoding pipeline
```

## Local Development
1. Install dependencies:
   ```bash
   cd apps/landing
   npm install
   ```
2. Run development server on port 3001 (isolated from web console on 3000):
   ```bash
   npm run dev
   ```
3. Run static build export:
   ```bash
   npm run build
   ```
   Static output will be exported to `apps/landing/out`.
