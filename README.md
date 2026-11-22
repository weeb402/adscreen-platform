# AdScreen Platform — Production Commercial SaaS

> Enterprise-grade Digital Advertising & Standee Management SaaS with Real Authentication, Server-Enforced RBAC, Anti-IDOR Tenant Scoping, Remote Hardware Kiosk Lockdown, and Zero Mock Data.

---

## 1. Production Architecture Overview

AdScreen Platform is built for commercial deployment to paying business clients. It operates strictly on live database rows, real device heartbeats, and cryptographically secure tokens.

```
                      ┌──────────────────────────────────────────────┐
                      │              SUPER ADMIN PORTAL              │
                      │             (/admin - Super Admin)           │
                      │  - Fleet Monitoring (Online/Offline/Playing) │
                      │  - Client Lifecycle (Provision/Suspend/Edit) │
                      │  - Remote Control (Lock/Unlock/Sync/Reboot)  │
                      │  - Security Audit Logs & CSV Usage Export    │
                      └──────────────────────┬───────────────────────┘
                                             │
                      ┌──────────────────────┴──────────────────────┐
                      │             CLIENT ORG PORTAL               │
                      │               (/client - Client)            │
                      │  - Zero IDOR Tenant Isolation (Client Org)  │
                      │  - Original Quality Media Upload (Magic Byte)│
                      │  - 8-Character Dynamic Standee Pairing      │
                      │  - Live Playback Loop Dispatcher            │
                      └──────────────────────┬───────────────────────┘
                                             │
                   ┌─────────────────────────┴────────────────────────┐
                   │                                                  │
        ┌──────────▼──────────┐                            ┌──────────▼──────────┐
        │   STANDBY / KIOSK   │                            │  ANDROID APK PLAYER │
        │    WEB PLAYER APP   │                            │   (Lock Task Mode)  │
        │       (/player)     │                            │ (Device Owner State)│
        │  - 15s Heartbeat    │                            │  - Hardware Watchdog│
        │  - Screen Wake Lock │                            │  - Offline Cache    │
        │  - Escape Blocker   │                            │  - System Bar Lock  │
        └─────────────────────┘                            └─────────────────────┘
```

---

## 2. Zero Dummy Data Guarantee

All hardcoded, mocked, and placeholder data has been permanently removed:
- **No Mock Clients**: Purged duplicates, XYZ, mock companies, and `@adscreen.internal` emails.
- **No Mock Devices**: Purged fake standees (`STD-W10-01`, `STD-AND-02`, `STD-W11-03`, `STD-AND-04`).
- **No Fake Metrics**: Zero hardcoded stats ("8 clients", "5 standees", "Looping Ads 24/7").
- **No Hardcoded PINs**: Purged client-side PIN `8492`. Screen unlock is validated exclusively via server API (`/api/v1/player/emergency-unlock`) or remote Admin command.
- **No 1-Click Demo Logins**: Completely removed demo login auto-fill panels and preset credentials.

---

## 3. Real Authentication & Role-Based Access Control (RBAC)

1. **Strict Portal Separation**:
   - The login page features two tabs: **Admin Portal** and **Client Portal**.
   - User roles are resolved strictly from the database metadata (`super_admin` vs `client`). Choosing a tab never grants a role.
   - If a Super Admin attempts to sign in via the Client Portal tab, the request is rejected with `403` and a role mismatch notice.
   - If a Client user attempts to sign in via the Admin Portal tab, access is immediately blocked.
2. **Account Creation**:
   - Client self-signup is disabled.
   - Only Super Admins can provision client accounts from the Super Admin Console (`/admin`).
   - Enrollment credentials (login URL, email, and auto-generated or admin-set password) are displayed once in a secure copyable modal.
3. **Session & Security**:
   - Passwords hashed with bcrypt / argon2.
   - Session stored in secure `httpOnly` cookies.
   - In-memory rate limiting blocks brute-force login attacks (5 attempts -> 15-minute cooldown).
   - Middleware guards `/admin/*` and `/client/*` with automatic redirect and authorization validation.
   - Anti-IDOR enforcement: every client database query and server action is strictly scoped to the logged-in client's `org_id`.

---

## 4. Environment Setup & Super Admin Seeding

### 1. Configure Environment Variables
Copy `.env.example` to `apps/web/.env.local`:
```bash
cp .env.example apps/web/.env.local
```

Fill in your production Supabase credentials and Super Admin details:
```env
NEXT_PUBLIC_APP_NAME="AdScreen Platform"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

ADMIN_EMAIL="admin@yourdomain.com"
ADMIN_PASSWORD="YourSecureAdminPassword123!"

NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-publishable-key"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
RECOVERY_MASTER_SECRET="your-256-bit-hex-master-secret"
MAX_UPLOAD_SIZE_BYTES=52428800
```

### 2. Seed Super Admin Account
Run the one-time Super Admin seed script:
```bash
cd apps/web
npm run seed:admin
```
This idempotently provisions the configured `ADMIN_EMAIL` as Super Admin linked to the master organization `AdScreen Platform HQ`.

---

## 5. Standee Player Physical Installation & Hardening Guide

### Option A: Windows Digital Standee (Windows 10 / 11 Enterprise & Pro)

#### 1. Windows Assigned Access (Dedicated Single-App Kiosk Mode)
Assigned Access runs the AdScreen Standee player in an isolated shell where desktop, taskbar, start menu, and keyboard shortcuts are locked by Windows kernel:
1. Open Windows **Settings** > **Accounts** > **Other users** > **Set up a kiosk**.
2. Select **Assigned access** > **Create new local kiosk account** (e.g. `AdScreenStandee`).
3. Choose **Microsoft Edge** as the kiosk app.
4. Set Kiosk Type to: **As a digital sign or interactive display**.
5. Enter the Standee Player URL: `http://localhost:3000/player` (or your production URL `https://your-domain.com/player`).
6. Set Idle Reset timer to: **Never / 0 minutes**.
7. Restart Windows. The display will boot directly into the locked player with keyboard escapes disabled.

#### 2. Windows Group Policy & Registry Lockdown (Auto-Logon & Watchdog)
To ensure the standee automatically restarts if power drops:
- **Auto-Logon**: Enable automatic logon into the kiosk user via `netplwiz` or `Sysinternals Autologon`.
- **Disable Sleep**: Set Power Plan to **High Performance**; Turn off display = **Never**; Put computer to sleep = **Never**.
- **Edge Kiosk Command Line**:
  ```cmd
  msedge.exe --kiosk "http://localhost:3000/player" --edge-kiosk-type=fullscreen --no-first-run --disable-pinch
  ```

---

### Option B: Android Standee Display (Android 8.0 - 15+)

#### 1. Android Enterprise Device Owner Provisioning (Lock Task Mode)
To lock an Android commercial standee or TV box into true hardware kiosk mode:
1. Factory reset the Android device.
2. At the "Welcome" setup screen, tap the screen blank space 6 times to open the QR Code provisioner.
3. Install the signed release player, then provision via ADB:
   ```bash
   adb install -r apps/web/public/downloads/releases/adscreen-player-v1.3.5.apk
   adb shell dpm set-device-owner com.adscreen.player/com.adscreen.player.receivers.KioskDeviceAdminReceiver
   ```
4. In Device Owner mode, the AdScreen Player calls `ActivityManager.startLockTask()`, which:
   - Permanently hides and blocks the Android Navigation Bar (Back, Home, Recent Apps).
   - Blocks the Android Notification Shade from being pulled down.
   - Disables power-off and restart dialogs without admin authorization.
   - Automatically relaunches the player on boot (`ACTION_BOOT_COMPLETED`).

#### 2. Android Screen Pinning Fallback (Unmanaged Devices)
If Device Owner is not configured on an unmanaged consumer tablet:
- Go to Android **Settings** > **Security** > **App Pinning / Screen Pinning**.
- Enable **App Pinning**.
- Open AdScreen Player and pin the application.

---

## 6. End-to-End Automated Verification Test Suite

A comprehensive 10-step verification test is provided in `scripts/verify_production_saas.py`. It tests:
1. **Login Page Cleanliness**: Zero demo logins, zero autofill buttons, zero mock accounts.
2. **Server Role Enforcement**: Super Admin rejected on Client tab; Client rejected on Admin tab.
3. **Super Admin Dashboard**: Real platform metrics, zero fake stats, zero dummy standees.
4. **Client Account Provisioning**: Super Admin creates real client with encrypted password shown once.
5. **Fleet & Audit Log Tabs**: Fleet view across all tenants; Security audit log tracking all actions.
6. **Session Termination**: Secure sign out with cookie invalidation.
7. **Client Scoped Portal**: Client dashboard loaded strictly for the client's own organization.
8. **Anti-IDOR Middleware**: Client attempting direct navigation to `/admin` is rejected with 403.
9. **8-Character Dynamic Pairing Code**: Client generates unique pairing code with 10-minute expiry.
10. **Standee Player Hardware Pairing**: `/player` exchanges code for encrypted credentials and links to client in real-time.

To run the verification test suite:
```bash
python scripts/verify_production_saas.py
```
Test results: **100% Passed (10/10 tests)**.
Screenshots saved to:
- `saas_test_1_login_clean.png`
- `saas_test_2_admin_dashboard.png`
- `saas_test_3_client_created_modal.png`
- `saas_test_4_all_screens_tab.png`
- `saas_test_5_audit_logs.png`
- `saas_test_6_client_portal.png`
- `saas_test_7_pairing_code_modal.png`
- `saas_test_8_player_standby.png`
- `saas_test_9_client_standee_paired.png`

---

## 7. Package Scripts Reference

| Command | Description |
|---|---|
| `npm run dev` | Start web dashboard on `http://localhost:3000` |
| `npm run seed:admin` | Idempotently seed the Super Admin configured via `ADMIN_EMAIL` |
| `npm run wipe:dummy` | Purge all legacy dummy data and reset DB to clean production state |
| `python scripts/verify_production_saas.py` | Run 10-step automated end-to-end SaaS verification suite |
