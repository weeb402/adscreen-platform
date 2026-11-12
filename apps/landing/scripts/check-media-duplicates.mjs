import fs from "fs";
import path from "path";

const SRC_DIR = "d:\\Add APK\\apps\\landing\\src";

function getAllFiles(dir, extensions = [".tsx", ".ts"]) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllFiles(fullPath, extensions));
    } else {
      if (extensions.some((ext) => fullPath.endsWith(ext))) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

const files = getAllFiles(SRC_DIR);
const assetMap = new Map(); // asset -> Set of { file, line }

const mediaRegex = /["'](\/video\/[a-zA-Z0-9_\-]+\.(mp4|webm|jpg|svg))["']/g;

for (const filePath of files) {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let match;
    while ((match = mediaRegex.exec(line)) !== null) {
      const asset = match[1];
      if (!assetMap.has(asset)) {
        assetMap.set(asset, new Set());
      }
      const relFile = path.relative("d:\\Add APK\\apps\\landing", filePath);
      assetMap.get(asset).add(`${relFile}:${i + 1}`);
    }
  }
}

console.log("==========================================");
console.log("   MEDIA ASSET USAGE VERIFICATION TABLE   ");
console.log("==========================================");

let hasDuplicates = false;
for (const [asset, usages] of assetMap.entries()) {
  const usageList = Array.from(usages);
  const status = usageList.length > 1 ? "FAIL (REUSED)" : "PASS (UNIQUE)";
  if (usageList.length > 1) {
    hasDuplicates = true;
  }
  console.log(`[${status}] ${asset}`);
  for (const u of usageList) {
    console.log(`    -> ${u}`);
  }
}

console.log("==========================================");

if (hasDuplicates) {
  console.error("❌ ERROR: Duplicate media asset usage detected! Every section must use a unique video/image.");
  process.exit(1);
} else {
  console.log("✅ SUCCESS: Zero media duplicates. Every section uses its own unique asset.");
  process.exit(0);
}
