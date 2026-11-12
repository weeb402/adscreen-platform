import os
import shutil
import zipfile
import hashlib
import json
import time

def build_windows_player():
    root_dir = os.path.abspath("d:/Add APK")
    electron_dist = os.path.join(root_dir, "apps/windows-player/node_modules/electron/dist")
    output_bundle = os.path.join(root_dir, "dist/AdScreen-Windows-Player")
    src_main = os.path.join(root_dir, "apps/windows-player/src/main.js")
    
    print("[1/5] Preparing bundle directory:", output_bundle)
    if os.path.exists(output_bundle):
        shutil.rmtree(output_bundle)
    os.makedirs(output_bundle, exist_ok=True)

    print("[2/5] Copying Electron standalone runtime...")
    for item in os.listdir(electron_dist):
        src_path = os.path.join(electron_dist, item)
        dst_path = os.path.join(output_bundle, item)
        if os.path.isdir(src_path):
            shutil.copytree(src_path, dst_path)
        else:
            shutil.copy2(src_path, dst_path)
    old_exe = os.path.join(output_bundle, "electron.exe")
    new_exe = os.path.join(output_bundle, "AdScreen-Player.exe")
    if os.path.exists(old_exe):
        os.rename(old_exe, new_exe)
    print("  -> Renamed executable to AdScreen-Player.exe")

    # Set up resources/app
    app_dir = os.path.join(output_bundle, "resources", "app")
    os.makedirs(app_dir, exist_ok=True)
    
    # Write package.json for electron app
    pkg_json = {
        "name": "adscreen-standee-player",
        "version": "1.0.0",
        "main": "main.js",
        "description": "AdScreen Commercial Standee & Kiosk Player"
    }
    with open(os.path.join(app_dir, "package.json"), "w", encoding="utf-8") as f:
        json.dump(pkg_json, f, indent=2)

    # Copy main.js into resources/app/
    shutil.copy2(src_main, os.path.join(app_dir, "main.js"))
    print("  -> Injected main.js into resources/app/")

    # Create Launch Standee Player.bat
    bat_content = """@echo off
:: ========================================================
:: AdScreen Platform - Standee & Kiosk Player (Desktop App)
:: ========================================================
title AdScreen Standee Player
cd /d "%~dp0"

echo --------------------------------------------------------
echo Launching AdScreen Native Standee Software...
echo Process: AdScreen-Player.exe
echo Press F11 at any time to toggle edge-to-edge fullscreen.
echo --------------------------------------------------------

if exist "%~dp0AdScreen-Player.exe" (
    start "" "%~dp0AdScreen-Player.exe"
    exit
) else (
    echo [ERROR] AdScreen-Player.exe was not found.
    pause
)
"""
    with open(os.path.join(output_bundle, "Launch Standee Player.bat"), "w", encoding="utf-8") as f:
        f.write(bat_content)

    # Create README.txt
    readme_content = """============================================================
ADSCREEN PLATFORM - DEDICATED WINDOWS STANDEE PLAYER APP
============================================================

This is the official native desktop application for running 
digital standees, advertising kiosks, and commercial displays 
on Windows 10 & Windows 11.

It runs as its own dedicated standalone software window:
- NO browser tabs (No Chrome, Brave, or Edge browser window)
- Real-time continuous ad looping
- True fullscreen edge-to-edge kiosk presentation
- Secure 6-character Standee Enrollment & Pairing

HOW TO LAUNCH:
1. Double-click "AdScreen-Player.exe" (or "Launch Standee Player.bat").
2. The AdScreen Player window will launch fullscreen.
3. The screen will display your 6-digit Standee Pairing Code.
4. From your Master Dashboard or Client Portal, enter the pairing code.
5. Your uploaded ads will immediately begin broadcasting!

SHORTCUTS:
- F11: Toggle Fullscreen on / off
- Ctrl+Shift+K: Toggle Kiosk Lock Mode
- Alt+F4: Exit Player (when unlocked)

AUTO-START ON WINDOWS BOOT:
To make your display start automatically whenever the PC or 
standee turns on:
1. Press Win + R, type: shell:startup and press Enter.
2. Right-click "Launch Standee Player.bat" -> Create Shortcut.
3. Move that shortcut into the Startup folder.
"""
    with open(os.path.join(output_bundle, "README.txt"), "w", encoding="utf-8") as f:
        f.write(readme_content)

    print("[3/5] Compressing standalone distribution into zip...")
    zip_destinations = [
        os.path.join(root_dir, "apps/web/public/downloads/AdScreen-Windows-Player.zip"),
        os.path.join(root_dir, "apps/landing/public/downloads/AdScreen-Windows-Player.zip")
    ]

    # Temporary zip
    temp_zip = os.path.join(root_dir, "dist/AdScreen-Windows-Player.zip")
    t0 = time.time()
    with zipfile.ZipFile(temp_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as zf:
        for root, dirs, files in os.walk(output_bundle):
            for file in files:
                abs_f = os.path.join(root, file)
                rel_f = os.path.relpath(abs_f, output_bundle)
                zf.write(abs_f, rel_f)
    print(f"  -> Compressed in {time.time()-t0:.2f}s")

    with open(temp_zip, "rb") as f:
        zip_bytes = f.read()
    sha256 = hashlib.sha256(zip_bytes).hexdigest()
    size_bytes = len(zip_bytes)
    size_mb = size_bytes / (1024 * 1024)
    print(f"[4/5] Package size: {size_mb:.2f} MB ({size_bytes} bytes), SHA256: {sha256}")

    for dest in zip_destinations:
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, "wb") as f:
            f.write(zip_bytes)
        print(f"  -> Deployed to: {dest}")

    print("[5/5] Updating latest.json metadata...")
    latest_json_path = os.path.join(root_dir, "apps/web/public/downloads/latest.json")
    metadata = {}
    if os.path.exists(latest_json_path):
        with open(latest_json_path, "r", encoding="utf-8") as f:
            metadata = json.load(f)
    
    metadata["windows"] = {
        "fileName": "AdScreen-Windows-Player.zip",
        "executableName": "AdScreen-Player.exe",
        "sizeBytes": size_bytes,
        "sizeFormatted": f"{size_mb:.1f} MB",
        "sha256": sha256,
        "minOs": "Windows 10 / 11 (64-bit)",
        "downloadUrl": "/downloads/AdScreen-Windows-Player.zip"
    }
    with open(latest_json_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)
    print("  -> Updated latest.json with new Windows package details")

    print("\nSUCCESS: Native Windows Standee Player package built & deployed successfully!")

if __name__ == "__main__":
    build_windows_player()
