import { chromium } from "playwright";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const latestJsonPath = path.resolve("apps/landing/public/downloads/latest.json");
const backupJsonPath = path.resolve("apps/landing/public/downloads/latest.backup.json");

async function testApkStates() {
  console.log("Starting Phase L5 APK Download States Tests...\n");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  // ---------------------------------------------------------------
  // STATE A: No APK Published (latest.json absent or downloadUrl empty)
  // ---------------------------------------------------------------
  console.log("--- Testing State A: No APK Published (Honest Disabled State) ---");
  if (fs.existsSync(latestJsonPath)) {
    fs.renameSync(latestJsonPath, backupJsonPath);
  }

  await page.goto("http://localhost:3001/#download", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);

  const disabledTextVisible = await page.getByText("The first Android build is not published yet").isVisible();
  const disabledBtnVisible = await page.getByRole("button", { name: "APK Build Pending" }).isVisible();
  const disabledBtnDisabled = await page.getByRole("button", { name: "APK Build Pending" }).isDisabled();

  console.log(`Disabled message visible: ${disabledTextVisible ? "PASS" : "FAIL"}`);
  console.log(`Disabled button visible: ${disabledBtnVisible ? "PASS" : "FAIL"}`);
  console.log(`Button strictly disabled: ${disabledBtnDisabled ? "PASS" : "FAIL"}`);

  if (!disabledTextVisible || !disabledBtnVisible || !disabledBtnDisabled) {
    throw new Error("State A Verification Failed");
  }

  // ---------------------------------------------------------------
  // STATE B: Real APK Published via publish-apk.mjs
  // ---------------------------------------------------------------
  console.log("\n--- Testing State B: Real APK Published via publish-apk.mjs ---");
  execSync("node tools/release/publish-apk.mjs --version=1.0.0 --versionCode=1", { stdio: "inherit" });

  const pageB = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await pageB.goto("http://localhost:3001/#download", { waitUntil: "domcontentloaded" });
  await pageB.waitForTimeout(1500);

  const downloadLink = pageB.getByRole("link", { name: "Download APK" });
  const downloadLinkVisible = await downloadLink.isVisible();
  const downloadHref = await downloadLink.getAttribute("href");

  const shaTextVisible = await pageB.getByText(/SHA-256:/).isVisible();
  const installStepsVisible = await pageB.getByText("Download the APK on the Android device.").isVisible();
  const minAndroidVisible = await pageB.getByText("Android 8.0+").isVisible();

  console.log(`Download APK link visible: ${downloadLinkVisible ? "PASS" : "FAIL"}`);
  console.log(`Download href: ${downloadHref}`);
  console.log(`SHA-256 checksum displayed: ${shaTextVisible ? "PASS" : "FAIL"}`);
  console.log(`Install step 1 visible: ${installStepsVisible ? "PASS" : "FAIL"}`);
  console.log(`Min Android requirement displayed: ${minAndroidVisible ? "PASS" : "FAIL"}`);

  if (!downloadLinkVisible || !shaTextVisible || !installStepsVisible || !minAndroidVisible) {
    throw new Error("State B Verification Failed");
  }

  // Clean up backup if any
  if (fs.existsSync(backupJsonPath)) {
    fs.unlinkSync(backupJsonPath);
  }

  console.log("\n==========================================");
  console.log("Phase L5 APK Pipeline Tests: ALL PASSED!");
  console.log("==========================================");
  await browser.close();
}

testApkStates().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
