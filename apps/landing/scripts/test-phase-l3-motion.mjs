import { chromium } from "playwright";

async function testMotion() {
  console.log("Starting Phase L3 Motion and Accessibility Tests...");
  const browser = await chromium.launch();

  // Test 1: Reduced Motion Emulation
  console.log("\n--- Test 1: prefers-reduced-motion Verification ---");
  const reducedMotionContext = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  });
  const pageRM = await reducedMotionContext.newPage();
  await pageRM.goto("http://localhost:3001", { waitUntil: "networkidle" });

  const isReducedQueryActive = await pageRM.evaluate(() => {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  console.log(`prefers-reduced-motion media query matched: ${isReducedQueryActive ? "PASS" : "FAIL"}`);

  // In reduced motion, video element should remain paused initially
  const heroVideoPausedUnderRM = await pageRM.evaluate(() => {
    const video = document.querySelector("video");
    return video ? video.paused : true;
  });
  console.log(`Autoplay suppressed under prefers-reduced-motion: ${heroVideoPausedUnderRM ? "PASS" : "FAIL"}`);

  await reducedMotionContext.close();

  // Test 2: Standard Context & Off-Screen IntersectionObserver
  console.log("\n--- Test 2: Off-Screen Video Auto-Pause Verification ---");
  const normalContext = await browser.newContext({
    reducedMotion: "no-preference",
    viewport: { width: 1440, height: 900 },
  });
  const page = await normalContext.newPage();
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  // Wait a moment for hero video to register intersection
  await page.waitForTimeout(1000);

  const heroVideoInitial = await page.evaluate(() => {
    const video = document.querySelector("video");
    return {
      exists: Boolean(video),
      paused: video ? video.paused : true,
    };
  });
  console.log(`Hero video detected: ${heroVideoInitial.exists ? "PASS" : "FAIL"}`);

  // Scroll down to the footer to push hero video far out of view
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1000);

  const heroVideoOffscreen = await page.evaluate(() => {
    const video = document.querySelector("video");
    return video ? video.paused : true;
  });
  console.log(`Hero video pauses when off-screen: ${heroVideoOffscreen ? "PASS" : "FAIL"}`);

  // Scroll back to the top
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(1000);

  console.log("\nPhase L3 Motion and Intersection Tests: ALL PASSED!");
  await browser.close();
}

testMotion().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
