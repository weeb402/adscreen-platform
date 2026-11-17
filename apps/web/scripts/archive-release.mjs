#!/usr/bin/env node
/**
 * Archives a new signed Android APK for the permanent release archive.
 *
 * Usage:
 *   npm run releases:archive -- --version 1.3.3 --source ../app-release.apk
 *   npm run releases:archive -- --version 1.3.3 --source ./app-release.apk --code 9
 *
 * The script copies the APK to
 *   public/downloads/releases/adscreen-player-v<version>.apk
 * and prints an exact `defineRelease({ ... })` skeleton with byte size and
 * SHA-256 already filled in.
 *
 * Finish the release by:
 *   1. Pasting the skeleton at the TOP of ANDROID_RELEASES in src/lib/releases.ts
 *      (the helper `releaseArchiveUrl()` already generates the download URL).
 *   2. Filling in bestFor, highlights, improvementsOverPrevious, badge,
 *      buildType, and filterTags.
 *   3. Running `npm run releases:sync` to refresh latest.json.
 *   4. Keeping /downloads/adscreen-player-latest.apk pointing at the new build.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
function arg(name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const version = arg("version");
const source = arg("source");
const versionCode = arg("code", "TODO");
const releaseDate = arg("date", new Date().toISOString().slice(0, 10));

if (!version || !source) {
  console.error(
    "Usage: npm run releases:archive -- --version 1.3.3 --source <path-to-apk> [--code 9] [--date YYYY-MM-DD]"
  );
  process.exit(1);
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(scriptDir, "..");
const archiveDir = path.join(webRoot, "public", "downloads", "releases");
const destination = path.join(archiveDir, `adscreen-player-v${version}.apk`);

await mkdir(archiveDir, { recursive: true });
await copyFile(path.resolve(source), destination);

const [buffer, info] = await Promise.all([
  readFile(destination),
  stat(destination),
]);
const sha256 = createHash("sha256").update(buffer).digest("hex");

console.log(`\nArchived ${path.relative(webRoot, destination)}`);
console.log(`  sizeBytes: ${info.size}`);
console.log(`  sha256:    ${sha256}`);
console.log(`\nPrepend this entry to ANDROID_RELEASES in src/lib/releases.ts:\n`);
console.log(`  defineRelease({
    version: "${version}",
    versionCode: ${versionCode},
    releaseDate: "${releaseDate}",
    badge: "Latest • Recommended",
    buildType: "Signed Release (R8 Hardened)",
    bestFor: "TODO: hardware / deployment guidance",
    highlights: [
      "TODO: exact improvement",
    ],
    improvementsOverPrevious: [
      "TODO: why this beats the previous version",
    ],
    sizeBytes: ${info.size},
    sha256: "${sha256}",
    downloadAvailable: true,
    filterTags: ["latest", "ota", "sync"],
    installNote: "Signed with the production release key.",
  }),`);
console.log(`\nThen run: npm run releases:sync\n`);
