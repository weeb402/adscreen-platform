# Architecture Specification - AdScreen Platform

## 1. System Topology

```mermaid
flowchart TD
    subgraph Cloud Infrastructure
        WebDashboard["Web Dashboard (Next.js App Router)"]
        EdgeFunctions["Edge Functions (/v1 Device API)"]
        Postgres["PostgreSQL + RLS (Supabase)"]
        Storage["Media Storage (Supabase Storage / S3)"]
        FCM["Firebase Cloud Messaging (High Priority Data)"]
    end

    subgraph Physical Signage Device
        subgraph Android Player App
            SyncEngine["Sync Engine (WorkManager + ETag)"]
            LocalDB["Room DB (Manifest, Cache, Event Queue)"]
            FileStorage["Local Verified Storage (SHA-256)"]
            Player["Playback Engine (Media3 ExoPlayer, Coil, WebView)"]
            KioskMgr["Kiosk Manager (DevicePolicyManager)"]
        end
    end

    WebDashboard -->|Admin Actions & RLS| Postgres
    WebDashboard -->|Signed Upload URL| Storage
    WebDashboard -->|Dispatch Command| EdgeFunctions
    EdgeFunctions -->|Send Push Notification| FCM
    FCM -.->|Data Message Wakeup| SyncEngine
    SyncEngine -->|Manifest & Commands Poll| EdgeFunctions
    SyncEngine -->|Download Media Assets| Storage
    SyncEngine -->|Persist State| LocalDB
    SyncEngine -->|Verify & Write| FileStorage
    LocalDB --> Player
    FileStorage --> Player
    KioskMgr -->|Enforce LockTask| Player
```

## 2. Core Modules

### 2.1 Web Dashboard (`apps/web`)
- **Technology Stack:** Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui, TanStack Table & Query, Zod.
- **Security Context:** Runs client-side for authenticated org members; Server Actions / Route Handlers enforce RLS and session privileges; service-role key is never exposed to the client bundle.
- **Neutral Branding:** Application title configured strictly via constant `NEXT_PUBLIC_APP_NAME="AdScreen Platform"`.

### 2.2 Backend & Storage (`supabase/`)
- **Database:** PostgreSQL with Row Level Security (RLS) on every table. Tenant isolation by `org_id`.
- **Manifest Resolver:** PostgreSQL stored procedure (`resolve_device_manifest`) computing the single source of truth for active campaigns, priorities, schedules, and fallback playlists.
- **Device API:** Deno Edge Functions versioned under `/v1`:
  - `POST /v1/device/claim`
  - `GET /v1/device/manifest`
  - `POST /v1/device/media-url`
  - `POST /v1/device/heartbeat`
  - `GET /v1/device/commands`
  - `POST /v1/device/commands/{id}/ack`
  - `POST /v1/device/events`
  - `GET /v1/device/pin-policy`
  - `POST /v1/device/fcm-token`

### 2.3 Android Player (`apps/android`)
- **Target Specifications:** `minSdk 26`, `targetSdk 35`, `compileSdk 35`.
- **Media Playback:** AndroidX Media3 ExoPlayer for seamless video loop/completion; Coil for image rendering with per-item timers; Sandboxed WebView for validated website URLs.
- **Offline Architecture:** ETag-based manifest caching, resumable downloads to temporary files, SHA-256 verification before atomic rename, LRU cache eviction (exempting items in active manifest).
- **Kiosk & Recovery:** Device Owner mode with `startLockTask()`, hidden gesture PIN unlock (PBKDF2-HMAC-SHA256, lockout penalties), remote admin exit, and HMAC-based time-windowed emergency recovery codes.
