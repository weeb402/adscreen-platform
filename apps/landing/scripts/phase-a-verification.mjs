import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import fs from "fs";
import path from "path";

const BASE_URL = process.env.BASE_URL || "http://localhost:3001";
const APP_URL = process.env.APP_URL || "http://localhost:3000";
const OUTPUT_DIR = path.resolve(process.cwd(), "../../qa/phase-a");

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const FORBIDDEN_PHRASES = [
  "Instant",
  "(0s)",
  "24/7",
  "never stops",
  "Zero license",
  "expensive",
  "proprietary",
  "Works across every screen",
  "any Smart TV",
  "Any PC",
  "auto-kiosk",
  "retail chain",
  "licensing traps",
  "guaranteed",
  "unlimited",
  "#1",
  "best",
];

async function runPhaseAVerification() {
  console.log("==================================================");
  console.log("STARTING PHASE A AUTOMATED VERIFICATION SUITE");
  console.log(`Landing URL: ${BASE_URL}`);
  console.log(`Dashboard URL: ${APP_URL}`);
  console.log("==================================================");

  const results = {
    links: { passes: false, details: [] },
    headingOverflow: { passes: false, details: [] },
    noTabs: { passes: false },
    noScripts: { passes: false, forbiddenScriptLinksFound: [] },
    forbiddenPhrases: { passes: false, violations: [] },
    navPill: { passes: false },
    axe: { passes: false, violations: [] },
  };

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    // 1. Load Landing Page
    console.log("Loading landing page...");
    await page.goto(`${BASE_URL}?motion=full`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    // 2. CHECK 3.1: LINKS & HTTP 200
    console.log("\n[CHECK 3.1] Verifying Sign in & Create account links...");
    const navSignIn = await page.locator('nav a:has-text("Sign in")').getAttribute("href");
    const navSignUp = await page.locator('nav a:has-text("Create account")').getAttribute("href");
    const heroSignIn = await page.locator('#main-content a:has-text("Sign in")').first().getAttribute("href");
    const blockSignIn = await page.locator('#download-unified-card a:has-text("Sign in")').getAttribute("href");
    const blockSignUp = await page.locator('#download-unified-card a:has-text("Create account")').getAttribute("href");

    console.log(`  Nav Sign In: ${navSignIn}`);
    console.log(`  Nav Create Account: ${navSignUp}`);
    console.log(`  Hero Sign In: ${heroSignIn}`);
    console.log(`  Block 2 Sign In: ${blockSignIn}`);
    console.log(`  Block 2 Create Account: ${blockSignUp}`);

    // Verify target URLs match config
    const expectedLogin = `${APP_URL}/login`;
    const expectedSignup = `${APP_URL}/signup`;

    const linksMatch =
      navSignIn === expectedLogin &&
      navSignUp === expectedSignup &&
      heroSignIn === expectedLogin &&
      blockSignIn === expectedLogin &&
      blockSignUp === expectedSignup;

    // Check HTTP 200 in local stack for login and signup
    let loginHttp200 = false;
    let signupHttp200 = false;
    try {
      const loginRes = await context.request.get(expectedLogin);
      loginHttp200 = loginRes.status() === 200;
      const signupRes = await context.request.get(expectedSignup);
      signupHttp200 = signupRes.status() === 200;
      console.log(`  HTTP status ${expectedLogin} -> ${loginRes.status()}`);
      console.log(`  HTTP status ${expectedSignup} -> ${signupRes.status()}`);
    } catch (e) {
      console.warn("  Could not fetch dashboard URLs directly:", e.message);
    }

    // Verify Web player link is hidden when FEATURES.webPlayer = false
    const webPlayerLinks = await page.locator('a:has-text("Open web player")').count();
    console.log(`  'Open web player' count on page: ${webPlayerLinks} (expected 0 when feature flag off)`);

    results.links = {
      passes: linksMatch && webPlayerLinks === 0,
      linksMatch,
      loginHttp200,
      signupHttp200,
      webPlayerHidden: webPlayerLinks === 0,
    };
    console.log(`  Links Check Result: ${results.links.passes ? "PASS" : "FAIL"}`);

    // 3. CHECK 3.2: HEADING OVERFLOW & BOUNDING BOX ACROSS VIEWPORTS
    console.log("\n[CHECK 3.2] Checking Heading Overflow across viewports (1440, 1100, 820, 390)...");
    const viewports = [1440, 1100, 820, 390];
    let allViewportsPass = true;

    for (const width of viewports) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(300);

      // Scroll download section into view
      const downloadSec = page.locator("#download");
      await downloadSec.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);

      const heading = page.locator("#get-started-heading");
      const card = page.locator("#download-unified-card");

      const headingText = (await heading.innerText()).trim();
      const containsStarted = headingText.includes("STARTED");

      const hBox = await heading.boundingBox();
      const cBox = await card.boundingBox();

      // Check for overlap: horizontal overlap when stacked vs adjacent
      let intersects = false;
      if (hBox && cBox) {
        // If left column and right column are side by side
        if (width >= 1024) {
          intersects = hBox.x + hBox.width > cBox.x + 2;
        } else {
          // Stacked vertically: heading bottom shouldn't overlap card top
          intersects = hBox.y + hBox.height > cBox.y + 2;
        }
      }

      // Check horizontal scroll
      const noHorizScroll = await page.evaluate(() => {
        return document.documentElement.scrollWidth <= window.innerWidth + 1;
      });

      console.log(
        `  Width ${width}px: contains "STARTED"=${containsStarted}, intersects=${intersects}, noHorizScroll=${noHorizScroll}`
      );

      results.headingOverflow.details.push({
        width,
        containsStarted,
        intersects,
        noHorizScroll,
      });

      if (!containsStarted || intersects || !noHorizScroll) {
        allViewportsPass = false;
      }

      // Save screenshot at this viewport
      await page.screenshot({
        path: path.join(OUTPUT_DIR, `download_viewport_${width}px.png`),
      });
    }

    results.headingOverflow.passes = allViewportsPass;
    console.log(`  Heading Overflow Result: ${allViewportsPass ? "PASS" : "FAIL"}`);

    // Reset viewport to desktop
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);

    // 4. CHECK 3.3: NO TABS
    console.log("\n[CHECK 3.3] Checking for absence of tabs...");
    const tablists = await page.locator('#download [role="tablist"]').count();
    const tabs = await page.locator('#download [role="tab"]').count();
    results.noTabs = {
      passes: tablists === 0 && tabs === 0,
      tablistsCount: tablists,
      tabsCount: tabs,
    };
    console.log(`  Tablists: ${tablists}, Tabs: ${tabs} -> ${results.noTabs.passes ? "PASS" : "FAIL"}`);

    // 5. CHECK 3.4: NO SCRIPTS OFFERED (.bat, .ps1, .exe, .cmd, .sh)
    console.log("\n[CHECK 3.4] Checking all links for downloadable scripts...");
    const allLinks = await page.locator("a").evaluateAll((anchors) =>
      anchors.map((a) => a.getAttribute("href") || "")
    );
    const forbiddenExtensions = [".bat", ".ps1", ".exe", ".cmd", ".sh"];
    const scriptLinks = allLinks.filter((href) =>
      forbiddenExtensions.some((ext) => href.toLowerCase().endsWith(ext))
    );
    results.noScripts = {
      passes: scriptLinks.length === 0,
      forbiddenScriptLinksFound: scriptLinks,
    };
    console.log(
      `  Script links found: ${scriptLinks.length} ${scriptLinks.length > 0 ? JSON.stringify(scriptLinks) : ""} -> ${
        results.noScripts.passes ? "PASS" : "FAIL"
      }`
    );

    // 6. CHECK 3.5: FORBIDDEN PHRASES
    console.log("\n[CHECK 3.5] Checking for forbidden phrases in HTML...");
    const pageHtml = await page.content();
    const bodyText = await page.locator("body").innerText();

    const violations = [];
    for (const phrase of FORBIDDEN_PHRASES) {
      // Case-insensitive regex check with word boundary where applicable
      const regex = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (regex.test(bodyText) || regex.test(pageHtml)) {
        // Special exemption check: e.g. "Instant" or "(0s)"
        violations.push(phrase);
      }
    }
    results.forbiddenPhrases = {
      passes: violations.length === 0,
      violations,
    };
    console.log(
      `  Forbidden phrase violations: ${violations.length} ${
        violations.length > 0 ? JSON.stringify(violations) : "(None)"
      } -> ${results.forbiddenPhrases.passes ? "PASS" : "FAIL"}`
    );

    // 7. CHECK NAV PILL STYLING
    console.log("\n[NAV CHECK] Verifying floating pill navbar styling...");
    const navStyles = await page.locator("nav").first().evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        background: s.backgroundColor,
        borderRadius: s.borderRadius,
        boxShadow: s.boxShadow,
      };
    });
    const isPill =
      navStyles.borderRadius === "9999px" || parseInt(navStyles.borderRadius) >= 50;
    results.navPill = {
      passes: isPill,
      navStyles,
    };
    console.log(`  Navbar styles:`, navStyles, `-> ${isPill ? "PASS" : "FAIL"}`);

    // 8. ACCESSIBILITY AUDIT (AXE-CORE)
    console.log("\n[AXE-CORE AUDIT] Running automated accessibility audit...");
    await page.waitForTimeout(1000);
    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const seriousOrCritical = axeResults.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    results.axe = {
      passes: seriousOrCritical.length === 0,
      totalViolations: axeResults.violations.length,
      seriousOrCriticalCount: seriousOrCritical.length,
      violations: seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
      })),
    };
    console.log(
      `  Axe violations: ${axeResults.violations.length} total, ${seriousOrCritical.length} serious/critical -> ${
        results.axe.passes ? "PASS" : "FAIL"
      }`
    );

    // Save Full Page Screenshot
    console.log("\nCapturing full page screenshot...");
    await page.screenshot({
      path: path.join(OUTPUT_DIR, "phase_a_full_page.png"),
      fullPage: true,
    });

    // Write Summary JSON
    fs.writeFileSync(
      path.join(OUTPUT_DIR, "phase-a-summary.json"),
      JSON.stringify(results, null, 2)
    );

    console.log("\n==================================================");
    console.log("PHASE A VERIFICATION COMPLETED");
    console.log(`Results saved to ${path.join(OUTPUT_DIR, "phase-a-summary.json")}`);
    console.log("==================================================");

    return results;
  } finally {
    await browser.close();
  }
}

runPhaseAVerification().catch((err) => {
  console.error("FATAL ERROR IN VERIFICATION:", err);
  process.exit(1);
});
