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

  const sidebar = page.locator("aside");
  await sidebar.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_sidebar_header_clean.png" });
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_dashboard_clean.png" });

  await browser.close();
  console.log("Logged in and captured dashboard & sidebar screenshots successfully!");
}

main().catch(console.error);
