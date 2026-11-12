import { chromium } from "playwright";

const b = await chromium.launch();
const p = await b.newPage();
p.on("requestfailed", (req) => console.log("FAILED REQ:", req.url(), req.failure()?.errorText));
p.on("response", (res) => {
  if (res.status() >= 400) console.log("HTTP ERROR:", res.status(), res.url());
});

await p.goto("http://localhost:3001");
await p.waitForTimeout(2000);
await b.close();
