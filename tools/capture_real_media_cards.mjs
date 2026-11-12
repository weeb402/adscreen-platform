import { chromium } from "./video/node_modules/playwright/index.mjs";

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();

  console.log("Logging in as 4harshbansal@gmail.com...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', "4harshbansal@gmail.com");
  await page.fill('input[name="password"]', "TestPassword123!");
  
  await Promise.all([
    page.waitForURL("**/dashboard", { timeout: 15000 }),
    page.click('button[type="submit"]')
  ]);

  await page.waitForTimeout(3000);

  // Take screenshot of the 3 standee cards
  const section = page.locator('text=Active Ads Running on Standee').locator('..').locator('..');
  await section.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_standee_cards_with_real_media.png" });
  console.log("Section screenshot saved!");

  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_dashboard_4harshbansal.png" });
  console.log("Full screenshot saved!");

  await browser.close();
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
