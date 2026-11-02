# Feature Status Table - AdScreen Platform

Classification legend:
- **[A] Fully implemented and tested**
- **[B] Partially implemented** (state exactly what is missing)
- **[C] Requires device provisioning or administrator configuration** (state exact steps)
- **[D] Not supported by the target operating system** (state why)

---

## Current Status (End of Phase 0)

| Module / Feature | Status | Details & Verification Results |
|---|:---:|---|
| **Environment Inspection** | **[A]** | Full environment audited: Windows 11, Node v24.19.0, npm 11.17.0, OpenJDK 21.0.8, Android SDK (build-tools 36.0.0, platforms 35/36), Git 2.55.0. |
| **Monorepo Structure** | **[A]** | `apps/web`, `apps/android`, `supabase/`, `docs/`, `.github/workflows/` created and configured. |
| **Secret & Artifact Hygiene** | **[A]** | Strict `.gitignore` active (ignoring `.env*`, `local.properties`, `google-services.json`, keystores, build caches). `.env.example` committed. Verified with `git status --ignored`. |
| **Documentation Skeleton** | **[A]** | All 9 core documents written: `ARCHITECTURE.md`, `DECISIONS.md`, `SETUP.md`, `DEPLOYMENT.md`, `PROVISIONING_ANDROID.md`, `SECURITY.md`, `RUNBOOK_RECOVERY.md`, `TESTING.md`, `FREE_TIER_LIMITS.md`. |
| **CI Automation** | **[A]** | `.github/workflows/ci.yml` defining Web App CI (lint, typecheck, build), Android CI (unit test, assembleDebug), and DB schema check. |
| **Web App Shell (Placeholder)** | **[A]** | Next.js 15 App Router + TypeScript + Tailwind CSS placeholder boots cleanly, typechecked (`tsc --noEmit`), linted (`eslint .`), and compiled (`next build`). |
| **Android Player Project** | **[A]** | Android project scaffolded with Kotlin 2.0.21, AGP 8.7.3, compileSdk 35, minSdk 26. Unit test passed (`testDebugUnitTest` 24/24 tasks). Debug APK assembled (`assembleDebug` generated `app-debug.apk` 9.4MB). |
| **Database Migrations & RLS** | **[A]** | Migrations `20261102000001_initial_schema.sql` and `20261102000002_manifest_resolver_and_storage.sql` applied cleanly from empty DB. All 11 RLS and resolver test suites passed. |
| **Device Kiosk (Device Owner)** | **[C]** | Architecture and provisioning doc ready; requires physical device or emulator provisioning via `adb shell dpm set-device-owner` (scheduled for Phase 7). |
| **FCM Push Notification** | **[C]** | Requires Firebase service account credentials for push dispatch; fallback polling supported without FCM (scheduled for Phase 8). |
| **Windows / iOS Player** | **[D]** | Explicitly out of scope for Android-first MVP (tracked in Section 13 for future phases). |

---

## Test Execution Summary (Phase 0)

1. **Web App Typecheck (`npm run typecheck`):**
   - Command: `tsc --noEmit`
   - Exit code: `0` (0 errors)
2. **Web App Lint (`npm run lint`):**
   - Command: `eslint .`
   - Exit code: `0` (0 warnings, 0 errors)
3. **Web App Build (`npm run build`):**
   - Command: `next build`
   - Exit code: `0` (Compiled and optimized static pages `/` and `/_not-found`)
4. **Android Unit Test (`./gradlew testDebugUnitTest`):**
   - Command: `.\gradlew.bat testDebugUnitTest`
   - Exit code: `0` (24 actionable tasks: 24 executed; `testScaffoldSanity` passed)
5. **Android Debug APK Assembly (`./gradlew assembleDebug`):**
   - Command: `.\gradlew.bat assembleDebug`
   - Exit code: `0` (37 actionable tasks; output: `apps/android/app/build/outputs/apk/debug/app-debug.apk`, 9.4 MB)
6. **Database Schema & RLS Test Suite (`npm run test:db`):**
   - Command: `node supabase/tests/run_tests.mjs`
   - Exit code: `0` (Clean migration application from empty DB, 7 RLS isolation/role tests, 4 manifest resolver stored procedure tests; 11/11 passed)
7. **Live Web Server Active:**
   - URL: `http://localhost:3000`
   - Verification: `curl.exe -I http://localhost:3000` -> `HTTP/1.1 200 OK`
