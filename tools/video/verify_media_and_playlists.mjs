import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Login
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "harsh.bansal@dhinfotech.in");
  await page.fill('input[type="password"]', "TestPassword123!");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/dashboard", { timeout: 10000 });

  // 1. Media Page
  await page.goto("http://localhost:3000/media", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_media_red_theme.png" });

  // 2. Playlists Page
  await page.goto("http://localhost:3000/playlists", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_playlists_red_theme.png" });

  // 3. New Device Pair Page
  await page.goto("http://localhost:3000/devices/new", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_new_device_red_theme.png" });

  await browser.close();
  console.log("Captured updated media, playlists, and pair screen screenshots!");
}

main().catch(console.error);
