# Security Architecture & Threat Model - AdScreen Platform

## 1. Tenancy & Row Level Security (RLS)

Every database table with tenant data incorporates an `org_id` column with strict Row Level Security enabled:
- **Helper Function:** `public.is_org_member(target_org uuid, min_role org_role)` checks caller membership against `auth.uid()` and compares hierarchy (`viewer < editor < admin < owner`).
- **No Direct Table Access for Credentials:**
  - `device_credentials` (stores only `secret_hash`, salt, and rotated timestamps)
  - `pairing_codes` (stores only `code_hash`, expiry, and rate-limit attempt counters)
  - `device_pin_policies` (stores only PBKDF2 salt, hash, and version)
  These tables have **no client SELECT/INSERT/UPDATE policies whatsoever**. Access is restricted strictly to Edge Functions utilizing the server-side service role and audited security-definer procedures.
- **Audit Logging:** Destructive or security-critical events (PIN updates, recovery codes, kiosk toggles, secret rotation, device revocation) write directly to `audit_log`.

---

## 2. Cryptographic Protocols

### 2.1 Device Authentication
1. **Pairing:** Claim codes are 6-character alphanumeric, valid for 15 minutes, hashed with SHA-256 before storage.
2. **Device Secret:** Upon claim, a cryptographically secure 256-bit secret is generated. Only its SHA-256 hash is persisted in the database.
3. **Secret Storage on Android:** The device secret is encrypted using Android Keystore AES-256-GCM and stored in encrypted shared preferences / DataStore.
4. **API Requests:** Requests carry `Authorization: Bearer <device_secret>` and `X-Device-Id: <uuid>`. The server verifies the secret with constant-time comparison against the stored hash.

### 2.2 Kiosk PIN Verification
- PINs are 6-8 digits, set in the dashboard by administrators.
- The server computes salt and hash using PBKDF2-HMAC-SHA256 (>= 210,000 iterations).
- The device stores only `{kdf, params, salt, hash, version}` in encrypted storage.
- Verification occurs offline on-device with constant-time byte comparison.
- **Lockout:** 5 failed attempts locks the PIN UI for 30 seconds, doubling up to a maximum of 15 minutes. Attempt counts and lock deadlines are persisted across restarts.

### 2.3 Emergency Recovery Code
- Derived dynamically on the server: `Truncated_8_Digit(HMAC-SHA256(recovery_key, device_id || counter || time_window))`.
- `recovery_key` is generated at device claim via HKDF from the master secret (`RECOVERY_MASTER_SECRET`), which lives solely in server environment secrets.
- Replay protection: counter increases monotonically; time window is 10 minutes with clock-skew tolerance.

### 2.4 Kiosk Exit Controls
- There is no shared static PIN, USB key file, or build-time override credential.
- Exiting kiosk mode requires either the per-device Exit PIN synced from the server or a valid PBKDF2/HMAC Emergency Recovery code.
- Successful recovery records an `emergency_recovery_used` event for audit.

---

## 3. Web & Edge Hardening
- **CSP Headers:** Restrict script execution, object-src, and frame ancestors.
- **SSRF Prevention:** The backend never fetches user-supplied URLs on behalf of clients. Website media types are resolved client-side in sandboxed iframes.
- **WebView Hardening in Android Player:**
  - `allowFileAccess = false`
  - `allowContentAccess = false`
  - No JavaScript bridge is registered (`addJavascriptInterface` is never used)
  - Navigation restricted to `http`/`https` schemes; website creatives run in a WebView with no file or content access
