import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

type UpdateRequest = {
  platform?: string;
  current_version_code?: number | string;
  app_version?: string;
};

const PUBLISHED_ANDROID_RELEASE = {
  version_code: 11,
  version_name: "1.3.5",
  download_url: "https://adscreen-web.vercel.app/downloads/adscreen-player-latest.apk",
  // Signed CI artifact from GitHub Actions run 44318993239.
  sha256_checksum: "d3a0895409fde6bbc5c1d8e64b07ad28ebc35fbcc86ba72bc078d1ee9e274f03",
  size_bytes: 3957754,
  mandatory: false,
  published_at: "2026-11-18T14:10:00.000Z",
} as const;

function parseVersionCode(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function noUpdate(platform: string, currentVersionCode: number) {
  return {
    update_available: false as const,
    platform,
    current_version_code: currentVersionCode,
    release: null,
  };
}

function publishedReleaseUpdate(platform: string, currentVersionCode: number) {
  // TODO(RE-ENABLE-OTA-SERVER): Uncomment after multi-version APK testing is complete
  /* OTA_SERVER_DISABLED_FOR_VERSION_TESTING
  const release = PUBLISHED_ANDROID_RELEASE;
  // Strict numeric gate: equal or older builds never receive an update.
  if (platform !== "android" || !(release.version_code > currentVersionCode)) {
    return noUpdate(platform, currentVersionCode);
  }
  return {
    update_available: true as const,
    platform,
    current_version_code: currentVersionCode,
    release: {
      version_code: release.version_code,
      version_name: release.version_name,
      download_url: release.download_url,
      sha256_checksum: release.sha256_checksum,
      size_bytes: release.size_bytes,
      mandatory: release.mandatory,
      published_at: release.published_at,
    },
  };
  */
  return noUpdate(platform, currentVersionCode);
}

async function checkForUpdate(platformInput: unknown, versionInput: unknown) {
  const platform = platformInput === "windows" ? "windows" : "android";
  const currentVersionCode = parseVersionCode(versionInput);
  const admin = createAdminClient();

  const { data: release, error } = await admin
    .from("app_releases")
    .select(
      "version_code, version_name, download_url, sha256_checksum, size_bytes, mandatory, created_at"
    )
    .eq("platform", platform)
    .gt("version_code", currentVersionCode)
    .order("version_code", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return publishedReleaseUpdate(platform, currentVersionCode);
  if (!release) return publishedReleaseUpdate(platform, currentVersionCode);

  // Second strict check protects against a bad DB row (e.g. a version string
  // accidentally written as a number or a row equal to the installed build).
  const remoteCode = Number(release.version_code);
  if (!Number.isFinite(remoteCode) || !(remoteCode > currentVersionCode)) {
    return publishedReleaseUpdate(platform, currentVersionCode);
  }

  // TODO(RE-ENABLE-OTA-SERVER): Uncomment after multi-version APK testing is complete
  /* OTA_SERVER_DISABLED_FOR_VERSION_TESTING
  return {
    update_available: true as const,
    platform,
    current_version_code: currentVersionCode,
    release: {
      version_code: remoteCode,
      version_name: release.version_name,
      download_url: release.download_url,
      sha256_checksum: release.sha256_checksum,
      size_bytes: release.size_bytes ?? 0,
      mandatory: Boolean(release.mandatory),
      published_at: release.created_at,
    },
  };
  */
  return noUpdate(platform, currentVersionCode);
}

export async function POST(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as UpdateRequest;
    const result = await checkForUpdate(
      body.platform,
      body.current_version_code
    );
    if ("error" in result) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: result.error } },
        { status: 500 }
      );
    }
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: {
          code: "BAD_REQUEST",
          message:
            err instanceof Error ? err.message : "Malformed update request.",
        },
      },
      { status: 400 }
    );
  }
}

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const result = await checkForUpdate(
    request.nextUrl.searchParams.get("platform"),
    request.nextUrl.searchParams.get("current_version_code")
  );

  if ("error" in result) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: result.error } },
      { status: 500 }
    );
  }
  return NextResponse.json(result);
}
