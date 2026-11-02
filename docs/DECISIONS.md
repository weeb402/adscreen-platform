# Architectural Decision Records (ADRs) - AdScreen Platform

## ADR-001: Monorepo Structure & Package Management
- **Date:** 2026-11-02
- **Context:** Project requires a cohesive multi-tier stack: web management dashboard (Next.js), native mobile/embedded player (Android Kotlin), database schema & edge functions (Supabase), and cross-tier documentation.
- **Decision:** Use a monorepo structure with `pnpm` workspaces for web and shared tools, alongside native Gradle for the Android application in `apps/android`.
- **Status:** Accepted.

## ADR-002: Neutral Working Title
- **Date:** 2026-11-02
- **Context:** Independent commercial deployment requiring zero brand association or invented company logos.
- **Decision:** Use the neutral working title `"AdScreen Platform"` defined in a centralized configuration constant (`NEXT_PUBLIC_APP_NAME` in Web, `APP_NAME` in Android and docs).
- **Status:** Accepted.

## ADR-003: Postgres Stored Procedure for Manifest Resolution
- **Date:** 2026-11-02
- **Context:** Device playlists and schedules depend on multi-factor precedence: device-specific assignment vs. group assignment, campaign priority, date/time ranges, day of week, active status, and fallback playlists. Calculating this across client and server causes drift.
- **Decision:** Implement the manifest resolver as a single PostgreSQL stored procedure (`resolve_device_manifest`) executed on the database server.
- **Status:** Accepted.

## ADR-004: Truthful Kiosk Capability Reporting
- **Date:** 2026-11-02
- **Context:** Kiosk enforcement behaves fundamentally differently depending on whether the app holds Device Owner status or user-consented screen pinning.
- **Decision:** The Android player queries `DevicePolicyManager.isDeviceOwnerApp()` and `ActivityManager.getLockTaskModeState()`. If not Device Owner, it truthfully reports `screen_pinning_only` or `none`. UI buttons enable only actions supported by the device's real reported state.
- **Status:** Accepted.

## ADR-005: Storage Provider Abstraction
- **Date:** 2026-11-02
- **Context:** Free-tier database and object storage platforms impose egress bandwidth limits. Direct media downloads could exceed free quotas quickly with multiple devices.
- **Decision:** Wrap media retrieval behind a `StorageProvider` interface (Supabase Storage initial implementation, Cloudflare R2 / S3 compatible ready).
- **Status:** Accepted.
