import { chromium } from "playwright";

const outDir = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361";

async function main() {
  const browser = await chromium.launch({ headless: true });

  // 1. Download section
  const page1 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page1.goto("http://localhost:3001/#download", { waitUntil: "networkidle" });
  await page1.waitForTimeout(1000);
  const downloadSection = page1.locator("#download");
  if (await downloadSection.count() > 0) {
    await downloadSection.scrollIntoViewIfNeeded();
    await page1.waitForTimeout(600);
    await page1.screenshot({ path: `${outDir}/desktop_1440_download_two_options.png` });
  } else {
    await page1.screenshot({ path: `${outDir}/desktop_1440_download_two_options.png`, fullPage: false });
  }
  await page1.close();

  // 2. Admin portal
  const page2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page2.goto("http://localhost:3000/admin", { waitUntil: "networkidle" });
  await page2.waitForTimeout(1000);
  await page2.screenshot({ path: `${outDir}/desktop_1440_admin_portal.png` });
  await page2.close();

  // 3. Client portal
  const page3 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page3.goto("http://localhost:3000/client", { waitUntil: "networkidle" });
  await page3.waitForTimeout(1000);
  await page3.screenshot({ path: `${outDir}/desktop_1440_client_portal.png` });
  await page3.close();

  await browser.close();
  console.log("All portal screenshots captured successfully.");
}

main().catch((err) => {
  console.error("Capture error:", err);
  process.exit(1);
});
