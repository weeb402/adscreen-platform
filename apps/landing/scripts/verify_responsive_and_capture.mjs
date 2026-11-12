import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const ARTIFACT_DIR = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361";

async function verifyBreakpoint(browser, width, height) {
  console.log(`\n--- Testing Breakpoint ${width}x${height} ---`);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  // Check horizontal overflow
  const overflow = await page.evaluate(() => {
    const docEl = document.documentElement;
    const body = document.body;
    return {
      scrollWidth: Math.max(docEl.scrollWidth, body.scrollWidth),
      clientWidth: Math.max(docEl.clientWidth, body.clientWidth),
      hasOverflow: Math.max(docEl.scrollWidth, body.scrollWidth) > Math.max(docEl.clientWidth, body.clientWidth) + 1,
    };
  });

  console.log(`[Width ${width}px] Overflow check:`, overflow);
  await context.close();
  return overflow;
}

async function captureMobileSections(browser) {
  console.log("\n--- Capturing 390px Mobile Viewport Section Screenshots ---");
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  // 1. Hero
  const heroEl = await page.locator("section").first();
  await heroEl.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_hero.png") });
  console.log("Captured: mobile_390_hero.png");

  // 2. Features Section
  const featuresEl = await page.locator("#features");
  await featuresEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await featuresEl.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_features.png") });
  console.log("Captured: mobile_390_features.png");

  // 3. Pinned Full-Bleed Section
  const pinnedEl = await page.locator("#how-it-works");
  await pinnedEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_pinned.png") });
  console.log("Captured: mobile_390_pinned.png");

  // 4. Stats Section
  const statsEl = await page.locator("#stats");
  await statsEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await statsEl.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_stats.png") });
  console.log("Captured: mobile_390_stats.png");

  // 5. Marquee Section
  const marqueeEl = await page.locator("#marquee");
  await marqueeEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await marqueeEl.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_marquee.png") });
  console.log("Captured: mobile_390_marquee.png");

  // 6. Get Started Form
  const downloadEl = await page.locator("#download");
  await downloadEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await downloadEl.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_get_started.png") });
  console.log("Captured: mobile_390_get_started.png");

  // 7. Footer
  const footerEl = await page.locator("footer");
  await footerEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await footerEl.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_footer.png") });
  console.log("Captured: mobile_390_footer.png");

  // 8. Mobile Menu Open
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.click("button[aria-label='Open main menu']");
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_menu_open.png") });
  console.log("Captured: mobile_390_menu_open.png");

  await context.close();
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  // Test 390px, 768px, 1440px
  await verifyBreakpoint(browser, 390, 844);
  await verifyBreakpoint(browser, 768, 1024);
  await verifyBreakpoint(browser, 1440, 900);

  // Capture all 390px sections
  await captureMobileSections(browser);

  await browser.close();
  console.log("\nVerification and screenshot capture complete!");
}

main().catch((err) => {
  console.error("Error during verification:", err);
  process.exit(1);
});
