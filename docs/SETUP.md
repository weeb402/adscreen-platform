# Local Development Setup Guide - AdScreen Platform

## 1. Prerequisites

| Tool | Minimum Version | Windows / macOS / Linux Notes |
|---|---|---|
| **Node.js** | `>= 20.0.0` | Tested on Node v24.19.0 |
| **pnpm** | `>= 9.0.0` | Install via `npm install -g pnpm` or invoke via `npx pnpm` |
| **Java JDK** | OpenJDK 21 LTS | Point `JAVA_HOME` to JDK 21 root |
| **Android SDK** | Build-Tools 35/36, Platforms 35/36 | Set `ANDROID_HOME` or define in `apps/android/local.properties` |
| **Git** | `>= 2.30.0` | Standard git client |
| **Docker & Supabase CLI** | Optional for local DB | Can alternatively point to hosted Supabase dev project |

---

## 2. Environment Configuration

1. Copy `.env.example` to `apps/web/.env.local`:
   ```bash
   cp .env.example apps/web/.env.local
   ```
2. Configure `apps/android/local.properties`:
   ```properties
   sdk.dir=C:\\Program Files (x86)\\Android\\android-sdk
   ```
3. Configure `apps/android/gradle.properties`:
   ```properties
   org.gradle.java.home=C:\\Program Files\\Android\\openjdk\\jdk-21.0.8
   ```

---

## 3. Running the Web Application

```bash
# Install dependencies from monorepo root
pnpm install

# Run Next.js in development mode
pnpm dev:web
```
Access the dashboard at `http://localhost:3000`.

---

## 4. Building the Android Application

```bash
cd apps/android

# Assemble debug APK
./gradlew assembleDebug

# Run unit tests
./gradlew testDebugUnitTest
```
The resulting debug APK is output at `apps/android/app/build/outputs/apk/debug/app-debug.apk`.
