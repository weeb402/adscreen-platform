import { chromium } from "./video/node_modules/playwright/index.mjs";

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();

  console.log("Logging in...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', "harsh.bansal@dhinfotech.in");
  await page.fill('input[name="password"]', "TestPassword123!");
  
  await Promise.all([
    page.waitForURL("**/dashboard", { timeout: 15000 }),
    page.click('button[type="submit"]')
  ]);

  await page.waitForTimeout(3000);
  
  // Find the standee cards section
  const section = page.locator('text=Active Ads Running on Standee').locator('..').locator('..');
  await section.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_standee_cards_redesigned.png" });
  console.log("Section screenshot saved!");

  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_dashboard_full_new_cards.png" });
  console.log("Full page screenshot saved!");

  await browser.close();
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
