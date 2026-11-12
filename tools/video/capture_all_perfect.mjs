import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  // 1. Download Section Top
  await page.evaluate(() => {
    const el = document.getElementById("download");
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/desktop_1440_download_top.png" });

  // 2. Download Section Bottom (Demo form)
  await page.evaluate(() => {
    const el = document.getElementById("download");
    window.scrollTo(0, el.offsetTop + 600);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/desktop_1440_download_bottom.png" });

  // 3. Full bleed pinned section with red card
  await page.evaluate(() => {
    const el = document.getElementById("how-it-works");
    window.scrollTo(0, el.offsetTop + 1100);
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/desktop_1440_pinned.png" });

  // 4. Stats section completed count
  await page.evaluate(() => {
    const el = document.getElementById("stats");
    window.scrollTo(0, el.offsetTop);
  });
  await page.waitForTimeout(1500); // Allow count-up (1.2s) to finish
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/desktop_1440_stats_complete.png" });

  await browser.close();
  console.log("Snapshots captured.");
}

main().catch(console.error);
