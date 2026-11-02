@echo off
REM ============================================================================
REM AdScreen Platform - Android Device Owner Provisioning Script
REM ============================================================================

echo [AdScreen Platform] Checking ADB connection...
adb devices
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] ADB is not recognized or no Android device is connected.
    exit /b 1
)

echo.
echo [1/3] Installing AdScreen Player APK with runtime permissions granted...
adb install -r -g "%~dp0..\apps\android\app\build\outputs\apk\debug\app-debug.apk"
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] APK installation failed.
    exit /b 1
)

echo.
echo [2/3] Setting Device Owner privilege...
echo NOTE: Android requires that NO user accounts (Google, WhatsApp, email) exist
echo       on the device prior to running this command (fresh or factory-reset device).
adb shell dpm set-device-owner com.adscreen.player/.receivers.KioskDeviceAdminReceiver
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [WARNING] Device Owner provisioning command returned a non-zero exit code.
    echo Common reasons:
    echo  1. Accounts exist on device -> Remove all accounts in Settings or factory reset.
    echo  2. Another admin app is active.
    echo  3. Android version is below 8.0.
    exit /b 1
)

echo.
echo [3/3] Device Owner set successfully!
echo Launching AdScreen Player into fullscreen Kiosk mode...
adb shell am start -n com.adscreen.player/.player.PlayerActivity

echo.
echo ============================================================================
echo Provisioning Complete!
echo To revoke Device Owner during testing:
echo   adb shell dpm remove-active-admin com.adscreen.player/.receivers.KioskDeviceAdminReceiver
echo ============================================================================
