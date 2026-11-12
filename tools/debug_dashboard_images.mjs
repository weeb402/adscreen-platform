import { chromium } from "./video/node_modules/playwright/index.mjs";

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();

  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err));

  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', "4harshbansal@gmail.com");
  await page.fill('input[name="password"]', "TestPassword123!");
  await Promise.all([
    page.waitForURL("**/dashboard", { timeout: 15000 }),
    page.click('button[type="submit"]')
  ]);

  await page.waitForTimeout(3000);

  const images = await page.$$eval('img', imgs => imgs.map(i => ({ src: i.src, naturalWidth: i.naturalWidth, naturalHeight: i.naturalHeight, complete: i.complete })));
  console.log('Images on dashboard:', JSON.stringify(images, null, 2));

  // Check the data in the DOM
  const cardsInfo = await page.$$eval('div.aspect-\\[9\\/16\\]', els => els.map(el => ({
    innerHtml: el.innerHTML,
    hasImg: !!el.querySelector('img'),
    hasVideo: !!el.querySelector('video')
  })));
  console.log('Cards info:', JSON.stringify(cardsInfo, null, 2));

  await browser.close();
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
