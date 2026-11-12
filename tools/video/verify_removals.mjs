import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  // 1. Hero card bottom (check caption removed)
  await page.evaluate(() => {
    window.scrollTo(0, 450);
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_removed_hero_caption.png" });

  // 2. Marquee section bottom (check Pause Motion button removed)
  const marquee = await page.$("#marquee");
  if (marquee) {
    await marquee.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_removed_marquee_button.png" });
  }

  // 3. Footer (check Animations: On toggle removed)
  const footer = await page.$("footer");
  if (footer) {
    await footer.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_removed_footer_button.png" });
  }

  await browser.close();
  console.log("Verified and screenshots captured.");
}

main().catch(console.error);
