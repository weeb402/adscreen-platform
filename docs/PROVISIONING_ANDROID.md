# Android Device Provisioning & Kiosk Setup - AdScreen Platform

## 1. Overview of Android Management Modes

Android offers two distinct management levels for kiosk applications:
1. **Device Owner (Fully Managed / Enterprise Kiosk):** The app has administrative authority to lock tasks without user confirmation, disable system UI (status bar, navigation, power menu), persist through reboots, and block uninstallation.
2. **Screen Pinning (Non-Owner Fallback):** The system prompts the user to allow pinning. The user can unpin at any time via OS gestures (Back + Overview). The app truthfully reports `screen_pinning_only` when in this state.

---

## 2. Dev/Test Provisioning via ADB

### Preconditions
- The device or emulator must have **zero user accounts** registered (no Google account, work account, or email account).
- If accounts are present, a factory reset is mandatory.
- Developer Options & USB Debugging must be enabled.

### Steps
1. Install the signed release player APK:
   ```bash
   adb install -r apps/web/public/downloads/releases/adscreen-player-v1.3.5.apk
   ```
2. Set the application as Device Owner:
   ```bash
   adb shell dpm set-device-owner com.adscreen.player/com.adscreen.player.receivers.KioskDeviceAdminReceiver
   ```
3. Verify status:
   ```bash
   adb shell dumpsys device_policy
   ```
   Look for `Admin: ComponentInfo{com.adscreen.player/com.adscreen.player.receivers.KioskDeviceAdminReceiver}` under `Device Owner`.

### Common ADB Errors
- `java.lang.IllegalStateException: Not allowed to set the device owner because there are already some accounts on the device`:
  **Fix:** Remove all Google/Exchange accounts in Settings > Passwords & Accounts, or factory reset.
- `java.lang.IllegalStateException: Not allowed to set the device owner because there are already some users on the device`:
  **Fix:** Remove guest/secondary users or factory reset.

---

## 3. Production Provisioning (QR Code Enrollment)

For commercial kiosk rollout on new/factory-reset devices:
1. Turn on the device and tap the welcome screen 6 times in the same spot.
2. The device launches the camera / QR scanner.
3. Scan the enrollment QR code generated from the dashboard containing:
   ```json
   {
     "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": "com.adscreen.player/com.adscreen.player.receivers.KioskDeviceAdminReceiver",
     "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": "https://adscreen-web.vercel.app/downloads/releases/adscreen-player-v1.3.5.apk",
     "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM": "<SHA-256-hex-of-apk>",
     "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
       "server_url": "https://api.yourdomain.com",
       "enrollment_token": "<token>"
     }
   }
   ```
4. The OS downloads the APK, verifies the checksum, sets it as Device Owner, and launches the initial pairing flow.
