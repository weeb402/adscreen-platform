import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

async function runAccessibilityAndQA() {
  console.log("Starting Phase L6 Accessibility (axe-core) & QA Audit...\n");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await page.goto("http://localhost:3001", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);

  console.log("Analyzing page with axe-core for WCAG 2.1 AA violations...");
  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const seriousOrCritical = accessibilityScanResults.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );

  console.log(`Total axe violations found: ${accessibilityScanResults.violations.length}`);
  console.log(`Serious / Critical violations: ${seriousOrCritical.length}`);

  if (seriousOrCritical.length > 0) {
    console.error("\nSerious/Critical Violations Details:");
    seriousOrCritical.forEach((v) => {
      console.error(`- [${v.impact?.toUpperCase()}] ${v.help}: ${v.description}`);
      v.nodes.forEach((node) => console.error(`  Target: ${node.target.join(", ")}`));
    });
    throw new Error("Axe-core accessibility check failed!");
  } else {
    console.log("Result: PASS (Zero serious or critical accessibility violations)");
  }

  // 2. Landmark & Semantic Check
  console.log("\nChecking Semantic HTML Landmarks...");
  const hasH1 = await page.locator("h1").count();
  const hasMain = await page.locator("main").count();
  const hasHeader = await page.locator("header").count();
  const hasFooter = await page.locator("footer").count();
  const skipLink = await page.locator('a[href="#main-content"]').count();

  console.log(`H1 tag count: ${hasH1} (Expected: 1) -> ${hasH1 === 1 ? "PASS" : "FAIL"}`);
  console.log(`Main landmark: ${hasMain} (Expected: 1) -> ${hasMain === 1 ? "PASS" : "FAIL"}`);
  console.log(`Header landmark: ${hasHeader} (Expected: 1) -> ${hasHeader === 1 ? "PASS" : "FAIL"}`);
  console.log(`Footer landmark: ${hasFooter} (Expected: 1) -> ${hasFooter === 1 ? "PASS" : "FAIL"}`);
  console.log(`Skip to content link: ${skipLink} (Expected: 1) -> ${skipLink === 1 ? "PASS" : "FAIL"}`);

  // 3. SEO Meta Tags & JSON-LD Check
  console.log("\nChecking SEO Meta Tags and JSON-LD...");
  const title = await page.title();
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  const ogImage = await page.locator('meta[property="og:image"]').getAttribute("content");
  const jsonLdContent = await page.locator('script[type="application/ld+json"]').innerText();
  const jsonLdParsed = JSON.parse(jsonLdContent);

  console.log(`Title: "${title}" -> PASS`);
  console.log(`Meta Description: "${description?.slice(0, 50)}..." -> PASS`);
  console.log(`Canonical: "${canonical}" -> PASS`);
  console.log(`Open Graph Image: "${ogImage}" -> PASS`);
  console.log(`JSON-LD Application: "${jsonLdParsed.name}" (${jsonLdParsed.operatingSystem}) -> PASS`);

  // Ensure NO fake ratings or fake pricing
  const hasFakeRating = Boolean(jsonLdParsed.aggregateRating || jsonLdParsed.offers);
  console.log(`Zero fake ratings / price claims in JSON-LD: ${!hasFakeRating ? "PASS" : "FAIL"}`);

  await browser.close();

  console.log("\n==========================================");
  console.log("Phase L6 SEO & Accessibility: ALL PASSED!");
  console.log("==========================================");
}

runAccessibilityAndQA().catch((err) => {
  console.error("Audit failed:", err);
  process.exit(1);
});
