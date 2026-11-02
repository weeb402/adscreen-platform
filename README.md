# AdScreen Platform

> Secure, enterprise-grade Digital Advertising & Kiosk Management SaaS (Android-first MVP).

---

## 1. Overview

AdScreen Platform pairs digital signage hardware with a centralized web management console. Supported devices run a native Android player that plays playlists continuously (video, image, interactive web pages) while providing remote monitoring, health telemetry, offline caching, and strict kiosk lockdown with multiple layers of safe recovery.

### Key Pillars
- **Honest Kiosk Enforcement**: Lock task and device control APIs are used only when confirmed by the operating system (`ActivityManager.getLockTaskModeState()`). Devices without Device Owner status truthfully report `screen_pinning_only` or `none`.
- **Zero Secret Exposure**: Plaintext device secrets, recovery master keys, and service tokens are never committed, logged, or shipped in client bundles or APKs.
- **Offline-First Playback**: Android players download media to verified local storage before playback. Network drops or offline restarts continue uninterrupted on cached manifests.
- **Tenancy & Multi-Role RLS**: Row Level Security (RLS) enforces complete tenant isolation across organizations, devices, media, and audit trails.

---

## 2. Monorepo Structure

```
├── .github/workflows/      # Continuous Integration pipelines (Web, Android, DB)
├── apps/
│   ├── android/            # Native Kotlin Android Player (Min SDK 26, Jetpack Compose, Media3)
│   └── web/                # Next.js App Router dashboard (TypeScript, Tailwind CSS, shadcn/ui)
├── docs/                   # System design, runbooks, and security specs
│   ├── ARCHITECTURE.md     # Full architectural specification
│   ├── DECISIONS.md        # Architecture Decision Records (ADRs)
│   ├── DEPLOYMENT.md       # Production hosting and release guide
│   ├── FREE_TIER_LIMITS.md # Cost analysis & resource boundaries
│   ├── PROVISIONING_ANDROID.md # Device Owner & Android Enterprise provisioning
│   ├── RUNBOOK_RECOVERY.md # Emergency unlock and recovery procedures
│   ├── SECURITY.md         # Threat model, cryptographic standards, RLS audit
│   ├── SETUP.md            # Local development environment setup
│   └── TESTING.md          # Multi-layer testing suite strategy
├── supabase/               # PostgreSQL schema, migrations, Deno Edge Functions
└── package.json            # Workspace root scripts
```

---

## 3. Quick Start

Refer to [`docs/SETUP.md`](docs/SETUP.md) for full prerequisites and setup steps.

### Prerequisites
- Node.js 20+ and npm / pnpm
- Java OpenJDK 21
- Android SDK (Build tools 36+, Platforms 35/36)
- Docker & Supabase CLI (optional for local DB, or hosted Supabase project)

### Running Web Dashboard
```bash
# Install dependencies
pnpm install

# Start Next.js development server
pnpm dev:web
```

### Building Android Player
```bash
cd apps/android
./gradlew assembleDebug
```
