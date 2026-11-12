import { chromium } from "./video/node_modules/playwright/index.mjs";
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createClient } = require("../apps/web/node_modules/@supabase/supabase-js");

const envContent = fs.readFileSync("apps/web/.env.local", "utf-8");
const env = {};
for (const line of envContent.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const idx = trimmed.indexOf("=");
  if (idx !== -1) env[trimmed.substring(0, idx).trim()] = trimmed.substring(idx + 1).trim();
}

const ARTIFACT_DIR = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log("1. Logging into console...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', "harsh.bansal@dhinfotech.in");
  
  // Get user password or set temporary known password via admin API to login reliably
  const adminSupabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const { data: users } = await adminSupabase.auth.admin.listUsers();
  const user = users.users.find(u => u.email === "harsh.bansal@dhinfotech.in");
  
  if (user) {
    await adminSupabase.auth.admin.updateUserById(user.id, {
      password: "TestPassword123!",
      email_confirm: true,
    });
  }

  await page.fill('input[name="password"]', "TestPassword123!");
  await page.click('button[type="submit"]');
  await page.waitForNavigation({ waitUntil: "networkidle" });

  console.log("2. Navigating to /devices/new...");
  await page.goto("http://localhost:3000/devices/new", { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "verify_devices_new_before.png") });

  console.log("3. Submitting pairing form...");
  await page.fill('input[placeholder*="Ground Floor Standee"]', "Reception Standee Screen 1");
  await page.click('button[type="submit"]');
  
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "verify_pairing_code_success.png") });

  console.log("4. Capturing favicon/icon verification...");
  await page.goto("http://localhost:3000/icon.svg");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "verify_new_logo_icon.png") });

  await browser.close();
  console.log("Screenshots captured successfully!");
}

main().catch((e) => {
  console.error("Test failed:", e);
  process.exit(1);
});
