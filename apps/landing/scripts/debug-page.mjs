import { chromium } from "playwright";

async function main() {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto("http://localhost:3001", { waitUntil: "networkidle" });
  await p.screenshot({
    path: "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/debug_screenshot.png",
    fullPage: true,
  });

  const styles = await p.evaluate(() => {
    const h1 = document.querySelector("h1");
    const comp = h1 ? window.getComputedStyle(h1) : null;
    const bodyComp = window.getComputedStyle(document.body);
    return {
      h1Color: comp ? comp.color : null,
      h1FontSize: comp ? comp.fontSize : null,
      h1FontFamily: comp ? comp.fontFamily : null,
      bodyBg: bodyComp.backgroundColor,
      videoCount: document.querySelectorAll("video").length,
      videoSources: Array.from(document.querySelectorAll("video source")).map((s) => s.src),
      scriptsCount: document.querySelectorAll("script").length,
      stylesheetCount: document.querySelectorAll('link[rel="stylesheet"]').length,
    };
  });
  console.log("STYLES & VIDEOS AUDIT:\n", JSON.stringify(styles, null, 2));
  await b.close();
}

main().catch(console.error);
