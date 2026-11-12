import { chromium } from "playwright";

async function main() {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto("http://localhost:3001/#download", { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(1000);

  const hasWindowsTab = await p.getByRole("button", { name: "Windows & PC" }).isVisible();
  const hasAndroidTab = await p.getByRole("button", { name: "Android (APK)" }).isVisible();
  const hasWebTab = await p.getByRole("button", { name: "Smart TV & Web" }).isVisible();
  const hasLaunchBtn = await p.getByRole("link", { name: "Launch Windows Player" }).isVisible();
  const hasBatBtn = await p.getByRole("link", { name: "Download Kiosk Script (.bat)" }).isVisible();

  console.log("TABS VERIFICATION:");
  console.log("Windows Tab:", hasWindowsTab ? "PASS" : "FAIL");
  console.log("Android Tab:", hasAndroidTab ? "PASS" : "FAIL");
  console.log("Smart TV Tab:", hasWebTab ? "PASS" : "FAIL");
  console.log("Launch Windows Player link:", hasLaunchBtn ? "PASS" : "FAIL");
  console.log("Download .bat script link:", hasBatBtn ? "PASS" : "FAIL");

  // Click on Android tab
  await p.getByRole("button", { name: "Android (APK)" }).click();
  await p.waitForTimeout(300);
  const hasDownloadApk = await p.getByRole("link", { name: "Download APK" }).isVisible();
  console.log("Download APK link under Android tab:", hasDownloadApk ? "PASS" : "FAIL");

  await b.close();
}

main().catch(console.error);
