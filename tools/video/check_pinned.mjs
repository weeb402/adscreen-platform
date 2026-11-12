import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  // Scroll into the pinned section so the red card slides up
  await page.evaluate(() => {
    const section = document.getElementById("how-it-works");
    window.scrollTo(0, section.offsetTop + 1100);
  });
  await page.waitForTimeout(1000);

  const scrolledInfo = await page.evaluate(() => {
    const section = document.getElementById("how-it-works");
    const rect = section.getBoundingClientRect();
    const redCard = section.querySelector(".bg-red");
    return {
      scrollY: window.scrollY,
      rectTop: rect.top,
      redCardTransform: redCard ? window.getComputedStyle(redCard).transform : null,
      redCardOpacity: redCard ? window.getComputedStyle(redCard).opacity : null,
      redCardRect: redCard ? redCard.getBoundingClientRect() : null,
    };
  });
  console.log("Scrolled info:", scrolledInfo);

  await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/desktop_1440_pinned.png" });
  await browser.close();
}

main().catch(console.error);
