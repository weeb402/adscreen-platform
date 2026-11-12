import { chromium } from "playwright";

async function main() {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto("http://localhost:3001/player", { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(1000);
  const text = await p.innerText("body");
  console.log("PLAYER SCREEN LOADED! Sample text:\n", text);
  await b.close();
}

main().catch(console.error);
