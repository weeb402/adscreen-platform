# Runbook: Emergency Device Recovery & Kiosk Unlock - AdScreen Platform

## 1. Purpose

This runbook defines operational procedures to recover an Android screen player that has lost connectivity, forgotten its PIN, or entered an unintended lock state. Under no circumstances should an authorized operator be permanently locked out of a device.

---

## 2. Recovery Scenarios & Procedures

### Scenario A: Operator Knows Device PIN
1. Tap the top-right corner of the screen 5 times rapidly within 3 seconds.
2. The hidden PIN entry overlay appears.
3. Enter the 6-8 digit admin PIN.
4. Select **"Exit Kiosk"** or **"Diagnostics"**.
5. Kiosk mode is disabled, system navigation bars return, and the standard Android launcher is accessible.

### Scenario B: Forgotten PIN, Device is Online
1. In the Web Management Dashboard, navigate to **Devices > [Device Name]**.
2. Click **"Exit Kiosk"** under Remote Actions (requires `admin` or `owner` role).
3. The server dispatches an `exit_kiosk` command via FCM push and updates the database queue.
4. The player receives the command, verifies cryptographic authenticity, calls `stopLockTask()`, releases system restrictions, and transitions to idle state.
5. Alternatively, reset the PIN in the dashboard; the device syncs the new policy within the heartbeat cycle.

### Scenario C: Forgotten PIN, Device is Offline (Emergency Recovery Code)
1. In the Web Management Dashboard, navigate to **Devices > [Device Name] > Security**.
2. Click **"Generate Emergency Recovery Code"** (action requires `admin` or `owner` role and is logged in `audit_log`).
3. The dashboard generates an 8-digit emergency code based on the device ID and current 10-minute time window.
4. On the physical device, trigger the hidden gesture (5 corner taps) and tap **"Emergency Unlock"**.
5. Enter the 8-digit recovery code.
6. The on-device verifier calculates `HMAC-SHA256(device_recovery_key, device_id || counter || time_window)`.
7. Upon successful match, kiosk mode is immediately released and an emergency recovery event is queued for transmission once connectivity resumes.

### Scenario D: App Crash Loop (Automatic Safety Kill-Switch)
- If the Android player crashes within 10 seconds of launch 3 consecutive times while in kiosk mode:
  - The application automatically disables kiosk mode on the 4th launch.
  - It clears the persistent `kiosk_active` flag.
  - It opens the diagnostic rescue screen displaying crash logs and options to re-pair or wipe local cache.

### Scenario E: Complete Development Reset (ADB)
If connected via USB on a dev/test build:
```bash
# Clear device owner
adb shell dpm remove-active-admin com.adscreen.player/com.adscreen.player.receivers.KioskDeviceAdminReceiver

# Or uninstall app
adb uninstall com.adscreen.player
```

### Scenario F: Physical Factory Reset (Last Resort)
If Device Owner was provisioned for production without an accessible exit code or ADB:
- Power down device.
- Boot into hardware recovery menu (typically Power + Volume Down).
- Select **"Wipe data / factory reset"**.
