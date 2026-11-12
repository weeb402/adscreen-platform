import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  await page.evaluate(() => {
    const section = document.getElementById("how-it-works");
    window.scrollTo(0, section.offsetTop + 400);
  });
  await page.waitForTimeout(1000);

  const debug = await page.evaluate(() => {
    const el = document.elementFromPoint(720, 450);
    const section = document.getElementById("how-it-works");
    const video = section.querySelector("video");
    const container = section.querySelector('[data-testid="video-player-container"]');
    const motionDiv = section.querySelector(".sticky > div");
    return {
      elementFromPoint: el?.tagName + "." + el?.className,
      videoWidth: video?.videoWidth,
      videoHeight: video?.videoHeight,
      videoCurrentTime: video?.currentTime,
      videoPaused: video?.paused,
      containerRect: container?.getBoundingClientRect(),
      motionDivTransform: motionDiv ? window.getComputedStyle(motionDiv).transform : null,
      motionDivRect: motionDiv?.getBoundingClientRect(),
      sectionRect: section?.getBoundingClientRect(),
    };
  });
  console.log("Debug info:", debug);
  await browser.close();
}

main().catch(console.error);
