import os
from playwright.sync_api import sync_playwright

ARTIFACTS_DIR = r"C:\Users\ADMIN\.gemini\antigravity\brain\314b32d6-3017-43d8-8e87-109310be3361"

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})

        # 1. Test Login Eye Icon Toggle
        print("Checking Login eye toggle...")
        page.goto("http://localhost:3000/login", wait_until="networkidle")
        page.fill("input#password", "ClientPassword123!")
        
        # Verify initial type is password
        assert page.get_attribute("input#password", "type") == "password"
        
        # Find Eye button and click it
        eye_btn = page.locator('button[title="Show password"]')
        assert eye_btn.is_visible()
        eye_btn.click()
        page.wait_for_timeout(400)
        
        # Verify type is now text
        assert page.get_attribute("input#password", "type") == "text"
        page.screenshot(path=os.path.join(ARTIFACTS_DIR, "verify_login_eye_icon.png"))
        print("PASS: Eye icon toggled password to plaintext correctly!")

        # 2. Check Client Portal for card removal
        print("Checking Client Portal for desk card removal...")
        page.locator('button:has-text("Client Portal")').click()
        page.fill("input[type=email]", "client@demo.com")
        page.fill("input#password", "ClientPassword123!")
        page.click("button[type=submit]")
        page.wait_for_url("**/client", timeout=15000)
        page.wait_for_timeout(1000)

        content = page.content()
        assert "Platform Administrator Desk" not in content, "FAIL: Card still in HTML"
        assert "Need More Screens or Custom Creative Ads?" not in content, "FAIL: Text still in HTML"
        page.screenshot(path=os.path.join(ARTIFACTS_DIR, "verify_client_no_desk_card.png"))
        print("PASS: Platform Administrator Desk card completely removed!")

        browser.close()

if __name__ == "__main__":
    run()
