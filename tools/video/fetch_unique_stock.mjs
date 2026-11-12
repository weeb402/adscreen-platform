import fs from "fs";
import path from "path";

const DOWNLOADS = "d:\\Add APK\\tools\\video\\downloads";

async function download(url, filename) {
  const dest = path.join(DOWNLOADS, filename);
  console.log(`Downloading ${url} -> ${dest}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`Downloaded ${filename} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
}

async function main() {
  await download("https://assets.mixkit.co/videos/4774/4774-720.mp4", "retail_store_ad.mp4");
  await download("https://assets.mixkit.co/videos/41527/41527-720.mp4", "mall_screen_ad.mp4");
  await download("https://assets.mixkit.co/videos/12716/12716-720.mp4", "highway_billboard.mp4");
}

main().catch(console.error);
