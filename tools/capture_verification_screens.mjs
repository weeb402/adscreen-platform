import { chromium } from "./video/node_modules/playwright/index.mjs";
import path from "node:path";

const ARTIFACT_DIR = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361";

async function capture() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  const page = await context.newPage();

  // 1. Standee Player (Unpaired)
  console.log("Capturing Standee Player (Unpaired)...");
  await page.goto("http://localhost:3000/player", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "verify_standee_player_unpaired.png"),
    fullPage: true,
  });

  // 2. Signup Page
  console.log("Capturing Signup Page...");
  await page.goto("http://localhost:3000/signup", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "verify_signup_page.png"),
    fullPage: true,
  });

  // 3. Login Page
  console.log("Capturing Login Page...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "verify_login_page.png"),
    fullPage: true,
  });

  // 4. Client Portal
  console.log("Capturing Client Portal...");
  await page.goto("http://localhost:3000/client", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "verify_client_portal.png"),
    fullPage: true,
  });

  await browser.close();
  console.log("All verification screenshots captured successfully!");
}

capture().catch((e) => {
  console.error(e);
  process.exit(1);
});
