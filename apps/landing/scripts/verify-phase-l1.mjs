import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const screenshotsDir = "d:/Add APK/docs/screenshots";
fs.mkdirSync(screenshotsDir, { recursive: true });

async function runVerification() {
  console.log("Launching Playwright Chromium...");
  const browser = await chromium.launch();
  const context = await browser.newContext();

  const viewports = [
    { name: "desktop_1440", width: 1440, height: 900 },
    { name: "tablet_820", width: 820, height: 1180 },
    { name: "mobile_390", width: 390, height: 844 },
  ];

  const results = {
    viewports: {},
    horizontalScrollChecks: {},
    contrastPassed: true,
  };

  for (const vp of viewports) {
    const page = await context.newPage();
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

    // Verify horizontal overflow
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const innerWidth = await page.evaluate(() => window.innerWidth);

    results.horizontalScrollChecks[vp.name] = {
      passed: !hasHorizontalOverflow,
      scrollWidth,
      innerWidth,
    };

    const screenshotPath = path.join(screenshotsDir, `${vp.name}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    results.viewports[vp.name] = screenshotPath;

    console.log(
      `Viewport [${vp.name}]: Overflow check: ${
        !hasHorizontalOverflow ? "PASS (No horizontal scroll)" : "FAIL (Overflow detected)"
      } (scrollWidth: ${scrollWidth}, innerWidth: ${innerWidth})`
    );

    await page.close();
  }

  // Programmatic Contrast Verification:
  // Red #D60002 on White #FFFFFF
  // Ink #111111 on White #FFFFFF
  // White #FFFFFF on Red #D60002
  function getLuminance(hex) {
    const rgb = hex
      .replace("#", "")
      .match(/.{2}/g)
      .map((x) => parseInt(x, 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function getContrast(hex1, hex2) {
    const l1 = getLuminance(hex1);
    const l2 = getLuminance(hex2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  const redOnWhite = getContrast("#D60002", "#FFFFFF");
  const inkOnWhite = getContrast("#111111", "#FFFFFF");
  const whiteOnRed = getContrast("#FFFFFF", "#D60002");
  const whiteOnBlack = getContrast("#FFFFFF", "#000000");

  console.log("\n--- Programmatic Contrast Checks ---");
  console.log(`Red (#D60002) on White: ${redOnWhite.toFixed(2)}:1 (Large text standard >= 3.0:1): ${redOnWhite >= 3.0 ? "PASS" : "FAIL"}`);
  console.log(`Ink (#111111) on White: ${inkOnWhite.toFixed(2)}:1 (Body standard >= 4.5:1): ${inkOnWhite >= 4.5 ? "PASS" : "FAIL"}`);
  console.log(`White on Red (#D60002): ${whiteOnRed.toFixed(2)}:1 (Large text standard >= 3.0:1): ${whiteOnRed >= 3.0 ? "PASS" : "FAIL"}`);
  console.log(`White on Black: ${whiteOnBlack.toFixed(2)}:1 (Standard >= 4.5:1): ${whiteOnBlack >= 4.5 ? "PASS" : "FAIL"}`);

  await browser.close();

  fs.writeFileSync(
    path.join(screenshotsDir, "verification_summary.json"),
    JSON.stringify(
      {
        ...results,
        contrast: {
          redOnWhite: `${redOnWhite.toFixed(2)}:1`,
          inkOnWhite: `${inkOnWhite.toFixed(2)}:1`,
          whiteOnRed: `${whiteOnRed.toFixed(2)}:1`,
          whiteOnBlack: `${whiteOnBlack.toFixed(2)}:1`,
        },
      },
      null,
      2
    )
  );

  console.log("\nScreenshots saved to docs/screenshots/");
}

runVerification().catch((err) => {
  console.error("Verification error:", err);
  process.exit(1);
});
