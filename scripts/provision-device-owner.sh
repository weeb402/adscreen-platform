#!/usr/bin/env bash
set -e

# ==============================================================================
# AdScreen Platform - Android Device Owner Provisioning Script
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APK_PATH="${SCRIPT_DIR}/../apps/android/app/build/outputs/apk/debug/app-debug.apk"

echo "[AdScreen Platform] Checking ADB connection..."
adb devices

echo ""
echo "[1/3] Installing AdScreen Player APK..."
adb install -r -g "${APK_PATH}"

echo ""
echo "[2/3] Setting Device Owner privilege..."
echo "NOTE: Device must have no existing user accounts."
adb shell dpm set-device-owner com.adscreen.player/.receivers.KioskDeviceAdminReceiver

echo ""
echo "[3/3] Launching AdScreen Player..."
adb shell am start -n com.adscreen.player/.player.PlayerActivity

echo ""
echo "Provisioning Complete! Device Owner active."
