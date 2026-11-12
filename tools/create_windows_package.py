import os
import zipfile
import hashlib

def create_windows_package():
    target_dirs = [
        "d:/Add APK/apps/landing/public/downloads",
        "d:/Add APK/apps/web/public/downloads"
    ]
    for d in target_dirs:
        os.makedirs(d, exist_ok=True)

    bat_content = """@echo off
:: ========================================================
:: AdScreen Platform - Windows Standee Kiosk Player v1.0.0
:: ========================================================
title AdScreen Standee Player
echo --------------------------------------------------------
echo Launching AdScreen Commercial Standee Player...
echo Press F11 at any time to toggle edge-to-edge fullscreen.
echo --------------------------------------------------------

:: Check if Microsoft Edge is available
where msedge >nul 2>&1
if %ERRORLEVEL% equ 0 (
    start msedge --kiosk "http://localhost:3000/player" --edge-kiosk-type=fullscreen --no-first-run --disable-pinch --disable-context-menu
    goto :done
)

:: Check if Google Chrome is available
where chrome >nul 2>&1
if %ERRORLEVEL% equ 0 (
    start chrome --kiosk "http://localhost:3000/player" --no-first-run --disable-pinch --disable-context-menu
    goto :done
)

:: Fallback to default browser
start "" "http://localhost:3000/player"

:done
exit
"""

    readme_content = """============================================================
ADSCREEN PLATFORM - WINDOWS STANDEE PLAYER v1.0.0
============================================================

HOW TO USE ON WINDOWS 10 / 11 LAPTOPS, PCs, & VERTICAL STANDEES:

1. Double-click "Launch Standee Player.bat" to start.
2. The player will open in dedicated edge-to-edge kiosk display mode.
3. Your screen will display a 6-digit Standee Pairing Code.
4. Log in to your Client Portal at:
   http://localhost:3000/client
5. Enter the pairing code under "Pair Standee Screen".
6. Select your uploaded ads to start continuous looping on this screen!

TIPS:
- Press F11 to toggle fullscreen.
- Unattended kiosks can add "Launch Standee Player.bat" to the Windows Startup folder (shell:startup) to auto-start on boot.
"""

    temp_zip = "d:/Add APK/tools/AdScreen-Windows-Player.zip"
    with zipfile.ZipFile(temp_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("Launch Standee Player.bat", bat_content)
        zf.writestr("README.txt", readme_content)

    with open(temp_zip, "rb") as f:
        zip_bytes = f.read()
    sha256 = hashlib.sha256(zip_bytes).hexdigest()
    size_bytes = len(zip_bytes)

    print(f"Windows Player zip generated: {size_bytes} bytes, SHA256: {sha256}")

    for d in target_dirs:
        dest = os.path.join(d, "AdScreen-Windows-Player.zip")
        with open(dest, "wb") as f:
            f.write(zip_bytes)
        print(f"Copied to: {dest}")

if __name__ == "__main__":
    create_windows_package()
