import fs from "fs";
import path from "path";

const DOWNLOADS = "d:\\Add APK\\tools\\video\\downloads";

async function checkAndDownload(baseId, name) {
  const try1080 = `https://assets.mixkit.co/videos/${baseId}/${baseId}-1080.mp4`;
  const try720 = `https://assets.mixkit.co/videos/${baseId}/${baseId}-720.mp4`;
  let targetUrl = try1080;
  let res = await fetch(try1080);
  if (!res.ok) {
    targetUrl = try720;
    res = await fetch(try720);
  }
  if (!res.ok) {
    console.log(`Failed to download ${baseId}`);
    return;
  }
  const dest = path.join(DOWNLOADS, `${name}.mp4`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`Downloaded ${name}.mp4 (${(buf.length / 1024 / 1024).toFixed(2)} MB) from ${targetUrl}`);
}

async function main() {
  await checkAndDownload("48129", "retail_counter");
  await checkAndDownload("15914", "shopping_mall");
  await checkAndDownload("22227", "outdoor_billboard");
  await checkAndDownload("31014", "highway_sign");
}

main().catch(console.error);
