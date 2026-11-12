import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

async function check() {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  console.log("Total violations:", results.violations.length);
  for (const v of results.violations) {
    console.log("Violation ID:", v.id, "Impact:", v.impact);
    for (const n of v.nodes) {
      console.log("  Target:", n.target, "\n  HTML:", n.html, "\n  Summary:", n.failureSummary, "\n  ---");
    }
  }
  await browser.close();
}

check().catch(console.error);
