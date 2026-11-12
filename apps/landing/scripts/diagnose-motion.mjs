import { chromium } from "playwright";

async function diagnose() {
  console.log("=== DIAGNOSING MOTION SYSTEM ===");
  const browser = await chromium.launch();

  // Test Mode A: reducedMotion: 'no-preference'
  const ctxA = await browser.newContext({
    reducedMotion: "no-preference",
    viewport: { width: 1440, height: 900 },
  });
  const pageA = await ctxA.newPage();
  await pageA.goto("http://localhost:3001", { waitUntil: "networkidle" });

  const marqueeA0 = await pageA.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });
  await pageA.waitForTimeout(1000);
  const marqueeA1 = await pageA.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });

  const movesUnderNoPreference = marqueeA0 !== marqueeA1;
  console.log("Mode: no-preference (OS animations enabled)");
  console.log("  t=0s transform:", marqueeA0);
  console.log("  t=1s transform:", marqueeA1);
  console.log("  Marquee moving:", movesUnderNoPreference ? "YES" : "NO");

  await ctxA.close();

  // Test Mode B: reducedMotion: 'reduce'
  const ctxB = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  });
  const pageB = await ctxB.newPage();
  await pageB.goto("http://localhost:3001", { waitUntil: "networkidle" });

  const marqueeB0 = await pageB.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });
  await pageB.waitForTimeout(1000);
  const marqueeB1 = await pageB.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });

  const movesUnderReduce = marqueeB0 !== marqueeB1;
  console.log("\nMode: reduce (OS animations disabled / Windows Visual effects off)");
  console.log("  t=0s transform:", marqueeB0);
  console.log("  t=1s transform:", marqueeB1);
  console.log("  Marquee moving:", movesUnderReduce ? "YES" : "NO (FROZEN by global CSS * rule)");

  // Check globals.css rule
  const globalCssCausesFreeze = await pageB.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    if (!el) return false;
    const dur = window.getComputedStyle(el).animationDuration;
    return dur === "0.00001s" || dur === "0.01ms" || dur === "0s";
  });
  console.log("  Animation duration overridden to 0s:", globalCssCausesFreeze);

  await ctxB.close();
  await browser.close();
}

diagnose().catch(console.error);
