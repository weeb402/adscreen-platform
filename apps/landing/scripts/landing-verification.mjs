import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const qaDir = path.resolve("d:/Add APK/qa");
fs.mkdirSync(qaDir, { recursive: true });

const BASE_URL = "http://localhost:3001";

async function runVerification() {
  console.log("==========================================================================");
  console.log("              MANDATORY LANDING PAGE VERIFICATION SUITE                  ");
  console.log("==========================================================================");

  const browser = await chromium.launch();
  const summary = {
    checks: {},
    screenshots: [],
    videoPath: null,
    axe: { passes: false, violations: [] },
  };

  // --------------------------------------------------------------------------
  // TEST 1: DESKTOP 1440x900 FULL MOTION (SCROLL TOUR + MOTION PROOFS)
  // --------------------------------------------------------------------------
  console.log("\n[1/5] Running Desktop (1440x900, full-motion) Scroll Tour & Checks...");
  const desktopCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
    recordVideo: {
      dir: qaDir,
      size: { width: 1440, height: 900 },
    },
  });

  const page = await desktopCtx.newPage();
  await page.goto(`${BASE_URL}?motion=full`, { waitUntil: "networkidle" });

  // CHECK: Hero layout at 1440x900
  const heroCheck = await page.evaluate(() => {
    const heading = document.querySelector("h1");
    const spans = heading ? Array.from(heading.querySelectorAll("span > span")) : [];
    const lines = spans.map((s) => s.textContent?.trim()).filter(Boolean);

    const subhead = document.querySelector("h1 + div p");
    const subheadBox = subhead?.getBoundingClientRect();

    const buttons = document.querySelectorAll("h1 + div a");
    const buttonsInsideViewport = Array.from(buttons).every((b) => {
      const box = b.getBoundingClientRect();
      return box.bottom <= 900 && box.top >= 0;
    });

    const heroCard = document.querySelector("section:first-of-type video")?.closest(".group");
    const heroCardBox = heroCard?.getBoundingClientRect();
    const heroCardVw = heroCardBox ? (heroCardBox.width / window.innerWidth) * 100 : 0;

    return {
      lineCount: lines.length,
      lines,
      subheadVisible: subheadBox ? subheadBox.bottom <= 900 : false,
      buttonsInsideViewport,
      heroCardVw: Math.round(heroCardVw),
      heroCardWidthPx: heroCardBox ? Math.round(heroCardBox.width) : 0,
    };
  });

  console.log("  Hero layout check:", heroCheck);
  summary.checks.hero = heroCheck;

  // CHECK: Marquee movement at t=0 and t=1s (scroll into view first)
  await page.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    if (el) el.scrollIntoView({ behavior: "instant", block: "center" });
  });
  await page.waitForTimeout(200);

  const marqueeT0 = await page.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });
  await page.waitForTimeout(1000);
  const marqueeT1 = await page.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });
  const marqueeMovedFull = marqueeT0 !== marqueeT1;
  console.log("  Marquee moving in full motion:", marqueeMovedFull ? "PASS" : "FAIL");
  summary.checks.marqueeFull = { marqueeT0, marqueeT1, moves: marqueeMovedFull };

  // Scroll back to top before recording scroll tour
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);

  // CHECK: Exactly ONE pause/play button per video container
  const controlsCheck = await page.evaluate(() => {
    const containers = document.querySelectorAll('[data-testid="video-player-container"]');
    const results = [];
    containers.forEach((c, idx) => {
      const buttons = c.querySelectorAll('[data-testid="video-play-toggle"]');
      results.push({ index: idx, buttonCount: buttons.length });
    });
    return {
      totalContainers: containers.length,
      allSingleButton: results.every((r) => r.buttonCount === 1),
      details: results,
    };
  });
  console.log("  Video controls check (single button per player):", controlsCheck);
  summary.checks.controls = controlsCheck;

  // CHECK: Text integrity & Forbidden phrases
  const textCheck = await page.evaluate(() => {
    const bodyText = document.body.innerText;
    const forbidden = [
      "retail chain",
      "zero runtime licensing traps",
      "Real Android native performance",
      "enterprise-grade",
      "guaranteed",
      "unlimited",
    ];

    const violations = forbidden.filter((phrase) =>
      bodyText.toLowerCase().includes(phrase.toLowerCase())
    );

    const captionMatches = bodyText.match(/UPDATE THE PLAYLIST AND THE SCREEN FOLLOWS/g) || [];

    return {
      forbiddenViolations: violations,
      captionCount: captionMatches.length,
      captionSingle: captionMatches.length === 1,
    };
  });
  console.log("  Text integrity check:", textCheck);
  summary.checks.textIntegrity = textCheck;

  // SCROLL TOUR: 120px steps, 60ms pause, screenshots at 8 percentages
  const maxScroll = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight
  );
  const targetPercentages = [0, 12, 25, 40, 55, 70, 85, 100];
  const capturedScreenshots = [];

  let currentStep = 0;
  const stepSize = 120;
  const totalSteps = Math.ceil(maxScroll / stepSize);

  for (let i = 0; i <= totalSteps; i++) {
    const scrollY = Math.min(i * stepSize, maxScroll);
    await page.evaluate((y) => window.scrollTo(0, y), scrollY);
    await page.waitForTimeout(60);

    const currentPct = Math.round((scrollY / maxScroll) * 100);

    for (let j = 0; j < targetPercentages.length; j++) {
      const target = targetPercentages[j];
      if (Math.abs(currentPct - target) <= 3 && !capturedScreenshots.includes(target)) {
        capturedScreenshots.push(target);
        const shotPath = path.join(qaDir, `screenshot_${target}pct.png`);
        await page.screenshot({ path: shotPath, fullPage: false });
        summary.screenshots.push({ percentage: target, path: shotPath });
        console.log(`  Captured screenshot at ${target}%: ${shotPath}`);
      }
    }
  }

  // Nav computed styles over sections
  const navStyles = await page.evaluate(() => {
    const nav = document.querySelector("header nav");
    if (!nav) return null;
    const style = window.getComputedStyle(nav);
    return {
      maskImage: style.maskImage,
      mixBlendMode: style.mixBlendMode,
      backdropFilter: style.backdropFilter,
      background: style.backgroundColor,
      boxShadow: style.boxShadow,
    };
  });
  console.log("  Nav computed styles:", navStyles);
  summary.checks.navStyles = navStyles;

  // Close context to finalize video recording
  await page.close();
  await desktopCtx.close();

  // Find and rename the recorded video
  const videoFiles = fs.readdirSync(qaDir).filter((f) => f.endsWith(".webm") && f !== "scroll-tour-desktop.webm");
  if (videoFiles.length > 0) {
    const latestVideo = path.join(qaDir, videoFiles[0]);
    const finalVideoPath = path.join(qaDir, "scroll-tour-desktop.webm");
    try {
      if (fs.existsSync(finalVideoPath)) fs.unlinkSync(finalVideoPath);
      fs.renameSync(latestVideo, finalVideoPath);
      summary.videoPath = finalVideoPath;
      console.log(`  Saved scroll tour video to: ${finalVideoPath}`);
    } catch {
      summary.videoPath = latestVideo;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 2: REDUCED MOTION MODE PROOF
  // --------------------------------------------------------------------------
  console.log("\n[2/5] Running Reduced Motion Check (reducedMotion: 'reduce')...");
  const reducedCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const redPage = await reducedCtx.newPage();
  await redPage.goto(`${BASE_URL}?motion=reduced`, { waitUntil: "networkidle" });

  await redPage.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    if (el) el.scrollIntoView({ behavior: "instant", block: "center" });
  });
  await redPage.waitForTimeout(200);

  const marqueeRedT0 = await redPage.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });
  await redPage.waitForTimeout(1000);
  const marqueeRedT1 = await redPage.evaluate(() => {
    const el = document.querySelector(".animate-marquee");
    return el ? window.getComputedStyle(el).transform : null;
  });

  const marqueePausedUnderReduce = marqueeRedT0 === marqueeRedT1;
  console.log("  Marquee paused in reduced motion:", marqueePausedUnderReduce ? "PASS" : "FAIL");
  summary.checks.marqueeReduce = {
    marqueeRedT0,
    marqueeRedT1,
    paused: marqueePausedUnderReduce,
  };

  await redPage.close();
  await reducedCtx.close();

  // --------------------------------------------------------------------------
  // TEST 3: OVERLAP CHECK AT 1440, 1100, 820, 390
  // --------------------------------------------------------------------------
  console.log("\n[3/5] Running Download Section Overlap Checks across Viewports...");
  const viewports = [1440, 1100, 820, 390];
  const overlapResults = [];

  for (const w of viewports) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 850 } });
    const vpPage = await ctx.newPage();
    await vpPage.goto(`${BASE_URL}`, { waitUntil: "networkidle" });

    const overlap = await vpPage.evaluate(() => {
      const heading = document.getElementById("get-started-heading");
      const card = document.getElementById("apk-download-card");
      if (!heading || !card) return { found: false };

      const hBox = heading.getBoundingClientRect();
      const cBox = card.getBoundingClientRect();

      const intersects = !(
        hBox.right < cBox.left ||
        hBox.left > cBox.right ||
        hBox.bottom < cBox.top ||
        hBox.top > cBox.bottom
      );

      const headingText = heading.innerText;
      const containsStarted = headingText.includes("STARTED");

      return {
        found: true,
        intersects,
        containsStarted,
        headingRight: Math.round(hBox.right),
        cardLeft: Math.round(cBox.left),
      };
    });

    overlapResults.push({ viewport: w, ...overlap });
    console.log(`  Viewport ${w}px overlap check:`, overlap);
    await ctx.close();
  }
  summary.checks.overlaps = overlapResults;

  // --------------------------------------------------------------------------
  // TEST 4: NO HORIZONTAL SCROLL AT 320, 390, 820, 1100, 1440, 1920
  // --------------------------------------------------------------------------
  console.log("\n[4/5] Running Horizontal Scroll Check across 6 Viewports...");
  const hScrollWidths = [320, 390, 820, 1100, 1440, 1920];
  const hScrollResults = [];

  for (const w of hScrollWidths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const p = await ctx.newPage();
    await p.goto(`${BASE_URL}`, { waitUntil: "networkidle" });

    const noHScroll = await p.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth <= window.innerWidth + 1;
    });

    hScrollResults.push({ width: w, noHorizontalScroll: noHScroll });
    console.log(`  Width ${w}px no horizontal scroll:`, noHScroll ? "PASS" : "FAIL");
    await ctx.close();
  }
  summary.checks.horizontalScroll = hScrollResults;

  // --------------------------------------------------------------------------
  // TEST 5: ACCESSIBILITY (AXE-CORE)
  // --------------------------------------------------------------------------
  console.log("\n[5/5] Running axe-core Accessibility Audit...");
  const axeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const axePage = await axeCtx.newPage();
  await axePage.goto(`${BASE_URL}`, { waitUntil: "networkidle" });
  await axePage.waitForTimeout(1000);

  try {
    const axeResults = await new AxeBuilder({ page: axePage })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const seriousOrCritical = axeResults.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );

    summary.axe = {
      passes: seriousOrCritical.length === 0,
      totalViolations: axeResults.violations.length,
      seriousOrCriticalCount: seriousOrCritical.length,
      violations: seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
        nodes: v.nodes.map((n) => ({ target: n.target, html: n.html, failureSummary: n.failureSummary })),
      })),
    };
    console.log("  axe-core audit:", summary.axe);
  } catch (err) {
    console.error("  axe-core execution error:", err);
  }
  await axeCtx.close();

  await browser.close();

  const reportPath = path.join(qaDir, "verification-summary.json");
  fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2));
  console.log(`\nVerification summary written to: ${reportPath}`);

  return summary;
}

runVerification().catch(console.error);
