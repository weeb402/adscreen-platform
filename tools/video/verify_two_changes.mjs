import { chromium } from "playwright";
import path from "path";

const ARTIFACT_DIR = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361";

async function verify() {
  const browser = await chromium.launch({ headless: true });

  // 1. Verify Desktop 1440px
  console.log("\n=== Testing Desktop 1440px ===");
  const context1440 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page1440 = await context1440.newPage();
  await page1440.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page1440.waitForTimeout(1000);

  // Check overflow
  const overflow1440 = await page1440.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  console.log("Desktop 1440 overflow:", overflow1440);

  // Capture Feature 01, 02, 03 at 1440px
  const featureCards = await page1440.$$('#features > div > div');
  console.log(`Found ${featureCards.length} feature items.`);

  if (featureCards[0]) {
    await featureCards[0].scrollIntoViewIfNeeded();
    await page1440.waitForTimeout(600);
    await page1440.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1440_feature_01.png") });
  }

  if (featureCards[1]) {
    await featureCards[1].scrollIntoViewIfNeeded();
    await page1440.waitForTimeout(600);
    await page1440.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1440_feature_02.png") });
  }

  if (featureCards[2]) {
    await featureCards[2].scrollIntoViewIfNeeded();
    await page1440.waitForTimeout(600);
    await page1440.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1440_feature_03.png") });
  }

  // Pinned Section at 1440px: Start, Middle, End
  const pinnedSec = await page1440.$("#how-it-works");
  if (pinnedSec) {
    const secBox = await pinnedSec.boundingBox();
    console.log("Pinned section box at 1440:", secBox);

    // Start of pinned section
    await page1440.evaluate(() => {
      const el = document.getElementById("how-it-works");
      window.scrollTo(0, el.offsetTop);
    });
    await page1440.waitForTimeout(800);
    await page1440.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1440_pinned_start.png") });

    // Middle of pinned section
    await page1440.evaluate(() => {
      const el = document.getElementById("how-it-works");
      window.scrollTo(0, el.offsetTop + el.offsetHeight * 0.45);
    });
    await page1440.waitForTimeout(800);
    await page1440.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1440_pinned_middle.png") });

    // End of pinned section
    await page1440.evaluate(() => {
      const el = document.getElementById("how-it-works");
      window.scrollTo(0, el.offsetTop + el.offsetHeight * 0.85);
    });
    await page1440.waitForTimeout(800);
    await page1440.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1440_pinned_end.png") });
  }
  await context1440.close();

  // 2. Verify Desktop 1920px
  console.log("\n=== Testing Desktop 1920px ===");
  const context1920 = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page1920 = await context1920.newPage();
  await page1920.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page1920.waitForTimeout(1000);

  const overflow1920 = await page1920.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  console.log("Desktop 1920 overflow:", overflow1920);

  // Pinned Section at 1920px: Middle
  await page1920.evaluate(() => {
    const el = document.getElementById("how-it-works");
    window.scrollTo(0, el.offsetTop + el.offsetHeight * 0.45);
  });
  await page1920.waitForTimeout(800);
  await page1920.screenshot({ path: path.join(ARTIFACT_DIR, "desktop_1920_pinned_middle.png") });
  await context1920.close();

  // 3. Verify Desktop 1280px (Standard Laptop)
  console.log("\n=== Testing Desktop 1280px ===");
  const context1280 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page1280 = await context1280.newPage();
  await page1280.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page1280.waitForTimeout(800);
  const overflow1280 = await page1280.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  console.log("Desktop 1280 overflow:", overflow1280);
  await context1280.close();

  // 4. Verify Mobile 390px
  console.log("\n=== Testing Mobile 390px ===");
  const context390 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page390 = await context390.newPage();
  await page390.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page390.waitForTimeout(800);

  const overflow390 = await page390.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  console.log("Mobile 390 overflow:", overflow390);

  // Mobile Features Section
  const mobileFeatures = await page390.$("#features");
  if (mobileFeatures) {
    await mobileFeatures.scrollIntoViewIfNeeded();
    await page390.waitForTimeout(600);
    await page390.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_features_verified.png") });
  }

  // Mobile Pinned Billboard
  await page390.evaluate(() => {
    const el = document.getElementById("how-it-works");
    window.scrollTo(0, el.offsetTop + el.offsetHeight * 0.45);
  });
  await page390.waitForTimeout(800);
  await page390.screenshot({ path: path.join(ARTIFACT_DIR, "mobile_390_pinned_billboard.png") });

  await context390.close();
  await browser.close();
  console.log("\nAll verifications completed.");
}

verify().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
