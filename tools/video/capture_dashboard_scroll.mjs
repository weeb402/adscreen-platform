import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "harsh.bansal@dhinfotech.in");
  await page.fill('input[type="password"]', "TestPassword123!");
  await page.click('button[type="submit"]');

  await page.waitForURL("**/dashboard", { timeout: 10000 });
  await page.waitForTimeout(1000);

  // 1. Top half
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_dashboard_top_cleaned.png" });

  // 2. Middle & bottom
  await page.evaluate(() => window.scrollBy(0, 1300));
  await page.waitForTimeout(500);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_dashboard_bottom_cleaned.png" });

  await browser.close();
  console.log("Full dashboard screenshots captured!");
}

main().catch(console.error);
