# Testing Strategy & Verification Suite - AdScreen Platform

## 1. Testing Pyramid

| Layer | Framework / Tool | Coverage Scope | Target Execution |
|---|---|---|---|
| **Database & RLS** | pgTAP / SQL tests | Multi-tenant isolation, role permissions, manifest resolver, idempotency | CI & Local DB |
| **Edge Functions** | Deno Test | Device auth, claim flow, rate limiting, ETag conditional GET | CI & Edge Runtime |
| **Web Unit & Component** | Vitest + React Testing Library | Zod schemas, UI components, date/timezone math, state hooks | CI & Local Web |
| **Web End-to-End** | Playwright | Full user journey: Signup → Org setup → Upload media → Playlist → Campaign → Pair device | CI & Headless Chrome |
| **Android Unit** | JUnit4 / MockK / Robolectric | Manifest parsing, SHA-256 verifier, LRU cache eviction, PIN PBKDF2 verifier, HMAC recovery code | Gradle (`testDebugUnitTest`) |
| **Android Instrumented** | AndroidX Test / Espresso | Room migrations, download manager interrupted resumption, lock task capability detector | Emulator / Physical Device |

---

## 2. Test Execution Commands

### Web Suite
```bash
# Unit & component tests
cd apps/web
pnpm test

# End-to-end tests
pnpm test:e2e
```

### Android Suite
```bash
cd apps/android

# Run unit tests
./gradlew testDebugUnitTest

# Run instrumented tests on connected device or emulator
./gradlew connectedDebugAndroidTest
```

### Database & Migrations
```bash
# Run pgTAP tests
supabase test db
```
