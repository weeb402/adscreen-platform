import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// Parse CLI arguments
const args = process.argv.slice(2);
const params = {};
for (const arg of args) {
  if (arg.startsWith("--")) {
    const [key, val] = arg.slice(2).split("=");
    params[key] = val;
  }
}

const apkPath = params.apk || "apps/android/app/build/outputs/apk/debug/app-debug.apk";
const fullApkPath = path.resolve(apkPath);

if (!fs.existsSync(fullApkPath)) {
  console.error(`Error: APK not found at ${fullApkPath}`);
  process.exit(1);
}

const stats = fs.statSync(fullApkPath);
const sizeBytes = stats.size;
const fileName = path.basename(fullApkPath);

console.log(`Calculating SHA-256 for ${fileName} (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB)...`);
const fileBuffer = fs.readFileSync(fullApkPath);
const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

const version = params.version || "1.0.0";
const versionCode = parseInt(params.versionCode || "1", 10);
const downloadUrl = params.url || `/downloads/${fileName}`;

const releaseMetadata = {
  version,
  versionCode,
  fileName,
  sizeBytes,
  sha256,
  minAndroid: "8.0",
  releasedAt: new Date().toISOString(),
  downloadUrl,
};

const downloadsDir = path.resolve("apps/landing/public/downloads");
fs.mkdirSync(downloadsDir, { recursive: true });

// Optionally copy APK to public downloads folder for local static serving
if (params.copy !== "false") {
  const destApk = path.join(downloadsDir, fileName);
  fs.copyFileSync(fullApkPath, destApk);
  console.log(`Copied APK to ${destApk}`);
}

const latestJsonPath = path.join(downloadsDir, "latest.json");
fs.writeFileSync(latestJsonPath, JSON.stringify(releaseMetadata, null, 2));

console.log(`\n======================================================`);
console.log(`          APK RELEASE PUBLISHED SUCCESSFULLY          `);
console.log(`======================================================`);
console.log(`Version:       ${version} (Build ${versionCode})`);
console.log(`File Name:     ${fileName}`);
console.log(`File Size:     ${(sizeBytes / (1024 * 1024)).toFixed(2)} MB (${sizeBytes} bytes)`);
console.log(`SHA-256:       ${sha256}`);
console.log(`Min Android:   Android 8.0 (API 26)`);
console.log(`Download URL:  ${downloadUrl}`);
console.log(`Metadata:      ${latestJsonPath}`);
console.log(`======================================================\n`);

console.log(`Upload Instructions for Free Production Distribution:`);
console.log(`1. GitHub Releases:`);
console.log(`   gh release create v${version} "${fullApkPath}" --title "Release v${version}" --notes "Android native signage player."`);
console.log(`   Then rerun: node tools/release/publish-apk.mjs --url="https://github.com/<owner>/<repo>/releases/download/v${version}/${fileName}" --copy=false`);
console.log(`2. Cloudflare R2 / AWS S3:`);
console.log(`   Upload "${fileName}" to public bucket and pass --url="https://cdn.yourdomain.com/${fileName}"\n`);
