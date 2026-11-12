import { chromium } from "playwright";
import path from "path";

const ARTIFACT_DIR = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361";

async function verify() {
  const browser = await chromium.launch({ headless: true });

  const viewports = [
    { name: "mobile_390", width: 390, height: 844 },
    { name: "tablet_768", width: 768, height: 1024 },
    { name: "desktop_1440", width: 1440, height: 900 },
    { name: "desktop_1920", width: 1920, height: 1080 },
  ];

  for (const vp of viewports) {
    console.log(`\n=== Testing Viewport: ${vp.name} (${vp.width}x${vp.height}) ===`);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    await page.goto("http://localhost:3001", { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    // 1. Check Horizontal Overflow
    const overflowCheck = await page.evaluate(() => {
      const docWidth = document.documentElement.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      return {
        clientWidth: docWidth,
        scrollWidth: scrollWidth,
        hasOverflow: scrollWidth > docWidth,
      };
    });
    console.log(`Overflow check [${vp.name}]:`, overflowCheck);

    // 2. Check for any video pause/play buttons
    const playToggleButtons = await page.$$('button[data-testid="video-play-toggle"], [aria-label*="Pause video"], [aria-label*="Play video"]');
    console.log(`Play/Pause buttons found [${vp.name}]: ${playToggleButtons.length} (Expected: 0)`);
    if (playToggleButtons.length > 0) {
      console.error(`ERROR: Found ${playToggleButtons.length} pause/play buttons on video cards!`);
    }

    // 3. Check video element attributes
    const videoAttributes = await page.evaluate(() => {
      const vids = Array.from(document.querySelectorAll("video"));
      return vids.map((v) => ({
        muted: v.muted,
        loop: v.loop,
        autoplay: v.autoplay,
        controls: v.controls,
        playsInline: v.playsInline,
      }));
    });
    console.log(`Video elements found [${vp.name}]: ${videoAttributes.length}`);
    videoAttributes.forEach((attr, idx) => {
      console.log(`  Video ${idx + 1}: muted=${attr.muted}, loop=${attr.loop}, autoplay=${attr.autoplay}, controls=${attr.controls}`);
    });

    // 4. Capture screenshots for Desktop 1440 & 1920 and Mobile 390
    if (vp.name === "desktop_1440" || vp.name === "desktop_1920" || vp.name === "mobile_390") {
      // Hero
      await page.screenshot({
        path: path.join(ARTIFACT_DIR, `${vp.name}_hero.png`),
      });

      // Features section
      const featuresElem = await page.$('section[id="features"]');
      if (featuresElem) {
        await featuresElem.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `${vp.name}_features.png`),
        });
      }

      // Stats section
      const statsElem = await page.$('section[id="stats"]');
      if (statsElem) {
        await statsElem.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `${vp.name}_stats.png`),
        });
      }

      // Marquee section
      const marqueeElem = await page.$('section[id="marquee"]');
      if (marqueeElem) {
        await marqueeElem.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `${vp.name}_marquee.png`),
        });
      }

      // Pinned full-bleed section
      const pinnedElem = await page.$('section[id="how-it-works"]');
      if (pinnedElem) {
        await page.evaluate(() => {
          const el = document.getElementById("how-it-works");
          if (el) window.scrollTo({ top: el.offsetTop + (el.offsetHeight * 0.45), behavior: "instant" });
        });
        await page.waitForTimeout(800);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `${vp.name}_pinned.png`),
        });
      }

      // Download / Get Started section
      const downloadElem = await page.$('section[id="download"]');
      if (downloadElem) {
        await downloadElem.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `${vp.name}_get_started.png`),
        });
      }

      // Footer
      const footerElem = await page.$('footer');
      if (footerElem) {
        await footerElem.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `${vp.name}_footer.png`),
        });
      }
    }

    await context.close();
  }

  await browser.close();
  console.log("\n✅ All viewports tested and screenshots captured successfully.");
}

verify().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
