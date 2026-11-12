import { chromium } from "playwright";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { createClient } = require("d:/Add APK/apps/web/node_modules/@supabase/supabase-js");

const supabaseUrl = "https://uddfiozewkjhkdoarutp.supabase.co";
const serviceKey = "sb_secret_otX3PiZD_4j4fzaqEmFjGA_WZ0faKmf";

async function main() {
  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
    type: "magiclink",
    email: "harsh.bansal@dhinfotech.in",
  });

  if (linkErr) {
    console.error("Error generating link:", linkErr);
    return;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const hashedToken = linkData.properties.hashed_token;
  console.log("Navigating to verify hash...");
  await page.goto(`http://localhost:3000/auth/callback?token_hash=${hashedToken}&type=magiclink`, {
    waitUntil: "networkidle",
  }).catch(() => {});

  await page.goto("http://localhost:3000/dashboard", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  const sidebar = page.locator("aside");
  if (await sidebar.count() > 0) {
    await sidebar.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_sidebar_header_clean.png" });
  } else {
    await page.screenshot({ path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/verify_sidebar_header_clean.png" });
  }

  await browser.close();
  console.log("Sidebar screenshot captured!");
}

main().catch(console.error);
