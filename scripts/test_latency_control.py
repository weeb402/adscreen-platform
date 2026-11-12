import time
import os
import json
from playwright.sync_api import sync_playwright

BASE_URL = "http://localhost:3000"
CLIENT_EMAIL = "client@demo.com"
CLIENT_PASSWORD = "ClientPassword123!"
ADMIN_EMAIL = "4harshbansal@gmail.com"
ADMIN_PASSWORD = "AdminPassword123!"
ARTIFACTS_DIR = r"C:\Users\ADMIN\.gemini\antigravity\brain\314b32d6-3017-43d8-8e87-109310be3361"

def log(msg):
    print(f"[FAST-CONTROL TEST] {msg}", flush=True)

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Context 1: Client Dashboard
        client_context = browser.new_context(viewport={"width": 1440, "height": 900})
        client_page = client_context.new_page()

        # Context 2: Standee Player
        player_context = browser.new_context(viewport={"width": 1080, "height": 1920})
        player_page = player_context.new_page()

        # Context 3: Super Admin Dashboard
        admin_context = browser.new_context(viewport={"width": 1440, "height": 900})
        admin_page = admin_context.new_page()

        created_device_id = None

        try:
            log("Step 1: Logging in as Client...")
            client_page.goto(f"{BASE_URL}/login?portal=client", wait_until="networkidle")
            client_page.fill('input[type=email]', CLIENT_EMAIL)
            client_page.fill('input[type=password]', CLIENT_PASSWORD)
            client_page.click('button[type=submit]')
            client_page.wait_for_url("**/client", timeout=15000)
            client_page.wait_for_timeout(1000)

            log("Step 2: Generating fresh pairing code for new player test...")
            pair_btn = client_page.locator('button:has-text("Pair Standee"), button:has-text("Pair First Screen")').first
            pair_btn.click()
            client_page.wait_for_timeout(2000)

            code_el = client_page.locator('.font-mono.font-black.text-3xl')
            pairing_code = code_el.inner_text().strip()
            log(f"Generated Pairing Code: {pairing_code}")
            client_page.click('button:has-text("Close")')
            client_page.wait_for_timeout(500)

            log("Step 3: Loading Standee Player and pairing...")
            player_page.goto(f"{BASE_URL}/player", wait_until="networkidle")
            player_page.wait_for_timeout(1500)

            player_page.fill('input[placeholder="XXXX-XXXX"]', pairing_code)
            player_page.click('button[type="submit"]')

            # Wait until connected (img or video appears since Demo pvt has media uploaded)
            ad_media = player_page.locator('img, video').first
            ad_media.wait_for(state="visible", timeout=15000)
            log("PASS: Player paired and ad media is playing full-screen!")
            player_page.screenshot(path=os.path.join(ARTIFACTS_DIR, "latency_1_playing.png"))

            # Refresh client dashboard to ensure the new screen is selected
            client_page.reload(wait_until="networkidle")
            client_page.wait_for_timeout(1000)

            # Wait 1.5s to ensure broadcast websocket channel & heartbeat are fully active
            player_page.wait_for_timeout(1500)

            # =====================================================================
            # CLIENT PORTAL CONTROL TESTS
            # =====================================================================
            log("--- CLIENT TEST A: PAUSE COMMAND LATENCY ---")
            pause_btn = client_page.locator('button:has-text("Pause")').first
            t0 = time.time()
            pause_btn.click()
            player_page.locator('text=Display Paused by Administrator').wait_for(state="visible", timeout=4000)
            c_pause = time.time() - t0
            log(f"CLIENT PAUSE SUCCESS in {c_pause:.2f}s!")
            player_page.screenshot(path=os.path.join(ARTIFACTS_DIR, "latency_2_paused.png"))
            assert c_pause < 3.0, f"Client Pause too slow: {c_pause:.2f}s"

            log("--- CLIENT TEST B: RESUME COMMAND LATENCY ---")
            client_page.wait_for_timeout(500)
            resume_btn = client_page.locator('button:has-text("Resume")').first
            t0 = time.time()
            resume_btn.click()
            player_page.locator('text=Display Paused by Administrator').wait_for(state="detached", timeout=4000)
            c_resume = time.time() - t0
            log(f"CLIENT RESUME SUCCESS in {c_resume:.2f}s!")
            player_page.screenshot(path=os.path.join(ARTIFACTS_DIR, "latency_3_resumed.png"))
            assert c_resume < 3.0, f"Client Resume too slow: {c_resume:.2f}s"

            log("--- CLIENT TEST C: STOP / UNLOCK (EXIT KIOSK) LATENCY ---")
            client_page.wait_for_timeout(500)
            stop_btn = client_page.locator('button:has-text("Stop & Exit Kiosk")').first
            t0 = time.time()
            stop_btn.click()
            player_page.locator('text=Standby Mode Active').wait_for(state="visible", timeout=4000)
            c_stop = time.time() - t0
            log(f"CLIENT STOP/UNLOCK SUCCESS in {c_stop:.2f}s!")
            player_page.screenshot(path=os.path.join(ARTIFACTS_DIR, "latency_4_stopped_standby.png"))
            assert c_stop < 3.0, f"Client Stop too slow: {c_stop:.2f}s"

            log("--- CLIENT TEST D: START / LOCK (ENTER KIOSK) LATENCY ---")
            client_page.wait_for_timeout(500)
            start_btn2 = client_page.locator('button:has-text("Start Ads")').first
            t0 = time.time()
            start_btn2.click()
            player_page.locator('img, video').first.wait_for(state="visible", timeout=4000)
            c_start = time.time() - t0
            log(f"CLIENT START/LOCK SUCCESS in {c_start:.2f}s!")
            player_page.screenshot(path=os.path.join(ARTIFACTS_DIR, "latency_5_restarted.png"))
            assert c_start < 3.0, f"Client Start too slow: {c_start:.2f}s"

            # =====================================================================
            # SUPER ADMIN PORTAL CONTROL TESTS
            # =====================================================================
            log("Step 4: Logging in as Super Admin to test Admin remote controls...")
            admin_page.goto(f"{BASE_URL}/login?portal=admin", wait_until="networkidle")
            admin_page.fill('input[type=email]', ADMIN_EMAIL)
            admin_page.fill('input[type=password]', ADMIN_PASSWORD)
            admin_page.click('button[type=submit]')
            admin_page.wait_for_url("**/admin", timeout=15000)
            admin_page.wait_for_timeout(1000)

            admin_page.locator('button:has-text("All Standee Screens")').click()
            admin_page.wait_for_timeout(1000)

            # Find row matching newly paired screen
            test_row = admin_page.locator('tr:has-text("STD-W11")').first
            assert test_row.is_visible(), "Standee screen row not found in Admin table!"

            log("--- ADMIN TEST E: ADMIN PAUSE LATENCY ---")
            t0 = time.time()
            test_row.locator('button[title*="Pause Ad Loop"]').click()
            player_page.locator('text=Display Paused by Administrator').wait_for(state="visible", timeout=4000)
            a_pause = time.time() - t0
            log(f"ADMIN PAUSE SUCCESS in {a_pause:.2f}s!")
            assert a_pause < 3.0, f"Admin Pause too slow: {a_pause:.2f}s"

            log("--- ADMIN TEST F: ADMIN RESUME LATENCY ---")
            admin_page.wait_for_timeout(500)
            t0 = time.time()
            test_row.locator('button[title*="Resume Ad Loop"]').click()
            player_page.locator('text=Display Paused by Administrator').wait_for(state="detached", timeout=4000)
            a_resume = time.time() - t0
            log(f"ADMIN RESUME SUCCESS in {a_resume:.2f}s!")
            assert a_resume < 3.0, f"Admin Resume too slow: {a_resume:.2f}s"

            log("--- ADMIN TEST G: ADMIN UNLOCK (STOP ADS) LATENCY ---")
            admin_page.wait_for_timeout(500)
            t0 = time.time()
            test_row.locator('button[title*="Unlock Screen Kiosk"]').click()
            player_page.locator('text=Standby Mode Active').wait_for(state="visible", timeout=4000)
            a_unlock = time.time() - t0
            log(f"ADMIN UNLOCK SUCCESS in {a_unlock:.2f}s!")
            assert a_unlock < 3.0, f"Admin Unlock too slow: {a_unlock:.2f}s"

            log("--- ADMIN TEST H: ADMIN LOCK (START ADS) LATENCY ---")
            admin_page.wait_for_timeout(500)
            t0 = time.time()
            test_row.locator('button[title*="Lock Screen Kiosk"]').click()
            player_page.locator('img, video').first.wait_for(state="visible", timeout=4000)
            a_lock = time.time() - t0
            log(f"ADMIN LOCK SUCCESS in {a_lock:.2f}s!")
            assert a_lock < 3.0, f"Admin Lock too slow: {a_lock:.2f}s"

            log("=====================================================================")
            log("ALL 8 CLIENT + ADMIN ULTRA-LOW LATENCY CONTROLS VERIFIED 100%!")
            log(f"  Client Pause:  {c_pause:.2f}s | Admin Pause:  {a_pause:.2f}s")
            log(f"  Client Resume: {c_resume:.2f}s | Admin Resume: {a_resume:.2f}s")
            log(f"  Client Stop:   {c_stop:.2f}s | Admin Unlock: {a_unlock:.2f}s")
            log(f"  Client Start:  {c_start:.2f}s | Admin Lock:   {a_lock:.2f}s")
            log("=====================================================================")

        finally:
            client_context.close()
            player_context.close()
            admin_context.close()
            browser.close()

if __name__ == "__main__":
    run()
