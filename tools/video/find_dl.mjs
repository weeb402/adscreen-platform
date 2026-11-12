import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://localhost:3001", { waitUntil: "networkidle" });

  const dlElements = await page.evaluate(() => {
    const list = Array.from(document.querySelectorAll("#download"));
    return list.map(el => ({
      tagName: el.tagName,
      className: el.className,
      rectTop: el.getBoundingClientRect().top + window.scrollY
    }));
  });
  console.log("Download elements:", dlElements);

  const dlHeading = await page.$("#get-started-heading");
  if (dlHeading) {
    await dlHeading.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/desktop_1440_get_started_heading.png" });
  }

  await browser.close();
}

main().catch(console.error);
