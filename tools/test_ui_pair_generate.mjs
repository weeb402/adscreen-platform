import { chromium } from "./video/node_modules/playwright/index.mjs";

async function test() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log("Navigating to login...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', "harsh.bansal@dhinfotech.in");
  await page.fill('input[name="password"]', "TestPassword123!");
  
  await Promise.all([
    page.waitForURL("**/dashboard", { timeout: 15000 }),
    page.click('button[type="submit"]')
  ]);
  console.log("Successfully logged in! Current URL:", page.url());

  // Go to /devices/new
  await page.goto("http://localhost:3000/devices/new", { waitUntil: "networkidle" });
  await page.waitForSelector('input[placeholder*="Ground Floor"]');
  await page.fill('input[placeholder*="Ground Floor"]', "Standee Reception Alpha 1");
  
  // Submit pairing form by targeting the Generate Pairing Code button
  await page.click('button:has-text("Generate Pairing Code")');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/debug_pairing_page.png" });
  
  // Wait for pairing code card
  await page.waitForSelector("text=Standee Pairing Code", { timeout: 15000 });
  console.log("Pairing code generated successfully on screen!");
  
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_pairing_code_generated_screen.png" });
  await browser.close();
  console.log("Screenshot saved!");
}

test().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
