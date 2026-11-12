#!/usr/bin/env bash
set -euo pipefail

# Provision a freshly reset Android device as an AdScreen kiosk.
# Usage:
#   ./scripts/provision-android-kiosk.sh [path/to/app-release.apk]
#
# The device must have no accounts and no existing device owner.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ANDROID_DIR="${REPO_ROOT}/apps/android"
MANIFEST="${ANDROID_DIR}/app/src/main/AndroidManifest.xml"
BUILD_FILE="${ANDROID_DIR}/app/build.gradle.kts"
APK_PATH="${1:-${ANDROID_DIR}/app/build/outputs/apk/release/app-release.apk}"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

[[ -f "${APK_PATH}" ]] || die "APK not found: ${APK_PATH}"
[[ -f "${MANIFEST}" ]] || die "Manifest not found: ${MANIFEST}"
[[ -f "${BUILD_FILE}" ]] || die "Gradle build file not found: ${BUILD_FILE}"

# The source manifest intentionally has no package attribute (Gradle supplies
# it), so use applicationId from Gradle and the receiver class from the manifest.
PACKAGE_NAME="$(sed -n 's/.*applicationId = "\([^"]*\)".*/\1/p' "${BUILD_FILE}" | head -n 1)"
[[ -n "${PACKAGE_NAME}" ]] || die "Could not determine applicationId from ${BUILD_FILE}"

RECEIVER_CLASS="$(sed -n 's/.*android:name="\([^"]*KioskDeviceAdminReceiver\)".*/\1/p' "${MANIFEST}" | head -n 1)"
[[ -n "${RECEIVER_CLASS}" ]] || die "Could not find KioskDeviceAdminReceiver in ${MANIFEST}"

if [[ "${RECEIVER_CLASS}" == .* ]]; then
  COMPONENT="${PACKAGE_NAME}/${RECEIVER_CLASS}"
else
  COMPONENT="${PACKAGE_NAME}/${RECEIVER_CLASS}"
fi

if command -v adb >/dev/null 2>&1; then
  ADB="$(command -v adb)"
elif [[ -n "${ANDROID_HOME:-}" && -x "${ANDROID_HOME}/platform-tools/adb" ]]; then
  ADB="${ANDROID_HOME}/platform-tools/adb"
elif [[ -x "${HOME}/AppData/Local/Android/Sdk/platform-tools/adb.exe" ]]; then
  ADB="${HOME}/AppData/Local/Android/Sdk/platform-tools/adb.exe"
else
  die "adb not found. Install Android platform-tools or set ANDROID_HOME."
fi

DEVICE_SERIAL="$("${ADB}" devices | awk 'NR > 1 && $2 == "device" { print $1; exit }')"
[[ -n "${DEVICE_SERIAL}" ]] || die "No authorized Android device detected. Enable USB debugging and authorize this computer."
ADB=("${ADB}" -s "${DEVICE_SERIAL}")

echo "AdScreen kiosk provisioning"
echo "  Serial:    ${DEVICE_SERIAL}"
echo "  Package:   ${PACKAGE_NAME}"
echo "  Receiver:  ${COMPONENT}"
echo "  APK:       ${APK_PATH}"
echo ""

echo "[1/3] Installing release APK..."
"${ADB[@]}" install -r "${APK_PATH}"

echo ""
echo "[2/3] Setting Device Owner..."
if "${ADB[@]}" shell dpm list-owners 2>/dev/null | grep -Fq "${PACKAGE_NAME}"; then
  echo "Device Owner is already set for ${PACKAGE_NAME}; skipping."
else
  echo "The device must have no Google/email/work accounts and no other device owner."
  "${ADB[@]}" shell dpm set-device-owner "${COMPONENT}"
fi

echo ""
echo "[3/3] Launching AdScreen kiosk..."
"${ADB[@]}" shell monkey -p "${PACKAGE_NAME}" -c android.intent.category.LAUNCHER 1 >/dev/null

echo ""
echo "Provisioning complete."
echo "To remove Device Owner during testing:"
echo "  adb shell dpm remove-active-admin ${COMPONENT}"
