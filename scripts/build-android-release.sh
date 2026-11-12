#!/usr/bin/env bash
set -euo pipefail

# Build and verify a signed AdScreen production APK.
# Required:
#   ADSCREEN_SERVER_URL     Public HTTPS URL of the deployed web app
#   ADSCREEN_OVERRIDE_PIN   Numeric technician PIN (4-12 digits)
# Optional:
#   JAVA_HOME               JDK 21 installation
#   ANDROID_HOME            Android SDK root

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ANDROID_DIR="${REPO_ROOT}/apps/android"
KEYSTORE_PROPERTIES="${ANDROID_DIR}/keystore/keystore.properties"
APK_PATH="${ANDROID_DIR}/app/build/outputs/apk/release/app-release.apk"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

[[ -f "${KEYSTORE_PROPERTIES}" ]] || die \
  "Missing ${KEYSTORE_PROPERTIES}. Create the permanent release keystore first."

: "${ADSCREEN_SERVER_URL:?Set ADSCREEN_SERVER_URL to the live HTTPS web URL}"
: "${ADSCREEN_OVERRIDE_PIN:?Set ADSCREEN_OVERRIDE_PIN to the chosen technician PIN}"

ADSCREEN_SERVER_URL="${ADSCREEN_SERVER_URL%/}"

[[ "${ADSCREEN_SERVER_URL}" =~ ^https:// ]] || die \
  "ADSCREEN_SERVER_URL must start with https://"
[[ "${ADSCREEN_SERVER_URL}" =~ localhost|127\.0\.0\.1|0\.0\.0\.0|10\.0\.2\.2|\[::1\] ]] && die \
  "ADSCREEN_SERVER_URL must not point to a localhost/emulator host."
[[ "${ADSCREEN_OVERRIDE_PIN}" =~ ^[0-9]{4,12}$ ]] || die \
  "ADSCREEN_OVERRIDE_PIN must be 4-12 digits."

# Resolve a JDK 21 install without pinning a machine-specific path in Gradle.
if [[ -z "${JAVA_HOME:-}" || ! -x "${JAVA_HOME}/bin/java" ]]; then
  for candidate in \
    "/c/Program Files/Android/Android Studio/jbr" \
    "${HOME}"/.jdks/* \
    "${HOME}"/AppData/Local/Temp/opencode/jdk21/* \
    "/c/Program Files/Java"/* \
    "/c/Program Files/Eclipse Adoptium"/*
  do
    if [[ -x "${candidate}/bin/java" ]]; then
      JAVA_HOME="${candidate}"
      break
    fi
  done
fi

if [[ -z "${JAVA_HOME:-}" || ! -x "${JAVA_HOME}/bin/java" ]]; then
  die "JDK 21 not found. Set JAVA_HOME to a JDK 21 installation."
fi
export JAVA_HOME

if [[ -z "${ANDROID_HOME:-}" ]]; then
  if [[ -n "${ANDROID_SDK_ROOT:-}" ]]; then
    ANDROID_HOME="${ANDROID_SDK_ROOT}"
  elif [[ -d "${HOME}/AppData/Local/Android/Sdk" ]]; then
    ANDROID_HOME="${HOME}/AppData/Local/Android/Sdk"
  fi
fi
[[ -n "${ANDROID_HOME:-}" && -d "${ANDROID_HOME}" ]] || die \
  "Android SDK not found. Set ANDROID_HOME."
export ANDROID_HOME

echo "Building signed AdScreen release..."
echo "  Server URL: ${ADSCREEN_SERVER_URL}"
echo "  PIN length: ${#ADSCREEN_OVERRIDE_PIN}"
echo "  JAVA_HOME:  ${JAVA_HOME}"

cd "${ANDROID_DIR}"
ADSCREEN_SERVER_URL="${ADSCREEN_SERVER_URL}" \
ADSCREEN_OVERRIDE_PIN="${ADSCREEN_OVERRIDE_PIN}" \
sh ./gradlew assembleRelease --no-daemon \
  -Padscreen.serverUrl="${ADSCREEN_SERVER_URL}" \
  -Padscreen.overridePin="${ADSCREEN_OVERRIDE_PIN}"

[[ -f "${APK_PATH}" ]] || die "Expected signed APK was not produced at ${APK_PATH}"

# Verify the APK signature with apksigner, falling back to jarsigner.
APKSIGNER_JAR=""
if [[ -d "${ANDROID_HOME}/build-tools" ]]; then
  BUILD_TOOLS_DIR="$(find "${ANDROID_HOME}/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)"
  if [[ -n "${BUILD_TOOLS_DIR}" && -f "${BUILD_TOOLS_DIR}/lib/apksigner.jar" ]]; then
    APKSIGNER_JAR="${BUILD_TOOLS_DIR}/lib/apksigner.jar"
  fi
fi

echo ""
echo "Verifying APK signature..."
if [[ -n "${APKSIGNER_JAR}" ]]; then
  "${JAVA_HOME}/bin/java" -jar "${APKSIGNER_JAR}" verify --verbose --print-certs "${APK_PATH}"
else
  "${JAVA_HOME}/bin/jarsigner" -verify -certs "${APK_PATH}"
fi

SHA256="$(sha256sum "${APK_PATH}" | awk '{print $1}')"
printf '%s  %s\n' "${SHA256}" "$(basename "${APK_PATH}")" > "${APK_PATH}.sha256"

echo ""
echo "============================================================"
echo "Signed APK: ${APK_PATH}"
echo "SHA-256:    ${SHA256}"
echo "Checksum:   ${APK_PATH}.sha256"
echo "============================================================"
