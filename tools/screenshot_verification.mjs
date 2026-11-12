import { chromium } from "playwright";

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Screenshot login page
  console.log("Navigating to http://localhost:3000/login...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/login_page.png" });
  console.log("Login screenshot captured.");

  // 2. Screenshot player page
  console.log("Navigating to http://localhost:3000/player...");
  await page.goto("http://localhost:3000/player", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/player_page.png" });
  console.log("Player screenshot captured.");

  // 3. Screenshot landing page hero
  console.log("Navigating to http://localhost:3001...");
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/landing_hero_check.png" });
  console.log("Landing screenshot captured.");

  await browser.close();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
