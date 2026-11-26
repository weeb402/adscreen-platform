#!/usr/bin/env node
/**
 * Syncs the canonical release registry in src/lib/releases.ts into
 * public/downloads/latest.json.
 *
 * Usage (Node 22.6+ / Node 24):
 *   npm run releases:sync
 *
 * It verifies every archived APK's exact byte size and SHA-256 before
 * writing, so a mistyped hash or missing binary fails loudly instead of
 * publishing a broken archive.
 */
import { createHash } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANDROID_RELEASES,
  LATEST_ANDROID_RELEASE,
  formatBytes,
} from "../src/lib/releases.ts";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(scriptDir, "..");
const publicDir = path.join(webRoot, "public");
const latestJsonPath = path.join(publicDir, "downloads", "latest.json");
const baseUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://adscreen-web.vercel.app"
).replace(/\/$/, "");

// QA build published alongside the rebuilt historical archive so testers can
// switch between every unpinned APK from the same downloads page.
const QA_TEST_VERSION = "1.4.0-test";

function absoluteUrl(url) {
  return /^https?:\/\//i.test(url) ? url : `${baseUrl}${url}`;
}

async function readExistingManifest() {
  try {
    const raw = await readFile(latestJsonPath, "utf8");
    return JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    return {};
  }
}

async function verifyArchive(release) {
  if (!release.downloadAvailable) {
    console.log(`… v${release.version} marked unavailable (no binary)`);
    return;
  }

  const relative = release.downloadUrl.replace(/^\/+/, "");
  const filePath = path.join(publicDir, relative);
  const [buffer, info] = await Promise.all([readFile(filePath), stat(filePath)]);
  const sha256 = createHash("sha256").update(buffer).digest("hex");

  if (info.size !== release.sizeBytes) {
    throw new Error(
      `v${release.version} size mismatch: file=${info.size} registry=${release.sizeBytes}`
    );
  }
  if (sha256 !== release.sha256) {
    throw new Error(
      `v${release.version} SHA-256 mismatch:\n  file=${sha256}\n  registry=${release.sha256}`
    );
  }

  console.log(
    `✓ v${release.version}  ${formatBytes(info.size)}  ${sha256.slice(0, 16)}…`
  );
}

const existing = await readExistingManifest();

for (const release of ANDROID_RELEASES) {
  await verifyArchive(release);
}

const latest = LATEST_ANDROID_RELEASE;
const releasedAt =
  existing.version === latest.version && existing.releasedAt
    ? existing.releasedAt
    : `${latest.releaseDate}T00:00:00.000Z`;

const releases = ANDROID_RELEASES.map((release) => ({
  version: release.version,
  versionCode: release.versionCode,
  releaseDate: release.releaseDate,
  badge: release.badge,
  buildType: release.buildType,
  bestFor: release.bestFor,
  highlights: release.highlights,
  improvementsOverPrevious: release.improvementsOverPrevious,
  downloadUrl: absoluteUrl(release.downloadUrl),
  sizeBytes: release.sizeBytes,
  sha256: release.sha256,
  downloadAvailable: release.downloadAvailable,
  filterTags: release.filterTags,
  ...(release.installNote ? { installNote: release.installNote } : {}),
}));

if (!releases.some((release) => release.version === QA_TEST_VERSION)) {
  throw new Error(
    `v${QA_TEST_VERSION} must be listed in the downloadable releases array`
  );
}

const manifest = {
  releasedAt,
  // TODO(RE-ENABLE-OTA-SERVER): Uncomment after multi-version APK testing is complete
  /* OTA_SERVER_DISABLED_FOR_VERSION_TESTING
  versionCode: latest.versionCode,
  version: latest.version,
  android: {
    sizeBytes: latest.sizeBytes,
    sha256: latest.sha256,
    downloadUrl: absoluteUrl("/downloads/adscreen-player-latest.apk"),
    fileName: "adscreen-player-latest.apk",
    minOs: existing.android?.minOs ?? "Android 7.0+",
  },
  */
  // Global server-side OTA pause. The full historical `releases` array below
  // is preserved for manual downloads of every archived APK version.
  versionCode: 0,
  version: "0.0.0-disabled",
  android: {
    sizeBytes: 0,
    sha256: "",
    downloadUrl: "",
    fileName: "adscreen-player-latest.apk",
    minOs: existing.android?.minOs ?? "Android 7.0+",
  },
  ota_dispatch_disabled: true,
  update_available: false,
  release: null,
  releases,
  windows: existing.windows ?? {},
};

await writeFile(latestJsonPath, `${JSON.stringify(manifest, null, 4)}\n`, "utf8");
console.log(
  `\nWrote ${path.relative(webRoot, latestJsonPath)} with ${releases.length} archived releases.`
);
