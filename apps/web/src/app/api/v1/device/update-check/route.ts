import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

type UpdateRequest = {
  platform?: string;
  current_version_code?: number | string;
  app_version?: string;
};

const PUBLISHED_ANDROID_RELEASE = {
  version_code: 7,
  version_name: "1.3.1",
  download_url: "https://adscreen-web.vercel.app/downloads/adscreen-player-latest.apk",
  sha256_checksum: "e6702a4ab8edcc9976fa3e804d9faa33726a0ac59a04d2fdf8174aab97c9558d",
  size_bytes: 3842592,
  mandatory: false,
  published_at: "2026-11-16T20:15:00.000Z",
} as const;

function parseVersionCode(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
}

async function checkForUpdate(platformInput: unknown, versionInput: unknown) {
  const platform = platformInput === "windows" ? "windows" : "android";
  const currentVersionCode = parseVersionCode(versionInput);
  const admin = createAdminClient();

  const { data: release, error } = await admin
    .from("app_releases")
    .select(
      "version_code, version_name, download_url, sha256_checksum, mandatory, created_at"
    )
    .eq("platform", platform)
    .gt("version_code", currentVersionCode)
    .order("version_code", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    // Fallback to the published signed Android release if DB is unavailable.
    if (platform === "android" && PUBLISHED_ANDROID_RELEASE.version_code > currentVersionCode) {
      return {
        update_available: true,
        platform,
        current_version_code: currentVersionCode,
        release: {
          version_code: PUBLISHED_ANDROID_RELEASE.version_code,
          version_name: PUBLISHED_ANDROID_RELEASE.version_name,
          download_url: PUBLISHED_ANDROID_RELEASE.download_url,
          sha256_checksum: PUBLISHED_ANDROID_RELEASE.sha256_checksum,
          size_bytes: PUBLISHED_ANDROID_RELEASE.size_bytes,
          mandatory: PUBLISHED_ANDROID_RELEASE.mandatory,
          published_at: PUBLISHED_ANDROID_RELEASE.published_at,
        },
      };
    }
    return {
      update_available: false,
      platform,
      current_version_code: currentVersionCode,
    };
  }

  if (!release) {
    if (platform === "android" && PUBLISHED_ANDROID_RELEASE.version_code > currentVersionCode) {
      return {
        update_available: true,
        platform,
        current_version_code: currentVersionCode,
        release: {
          version_code: PUBLISHED_ANDROID_RELEASE.version_code,
          version_name: PUBLISHED_ANDROID_RELEASE.version_name,
          download_url: PUBLISHED_ANDROID_RELEASE.download_url,
          sha256_checksum: PUBLISHED_ANDROID_RELEASE.sha256_checksum,
          size_bytes: PUBLISHED_ANDROID_RELEASE.size_bytes,
          mandatory: PUBLISHED_ANDROID_RELEASE.mandatory,
          published_at: PUBLISHED_ANDROID_RELEASE.published_at,
        },
      };
    }
    return {
      update_available: false,
      platform,
      current_version_code: currentVersionCode,
    };
  }

  return {
    update_available: true,
    platform,
    current_version_code: currentVersionCode,
    release: {
      version_code: release.version_code,
      version_name: release.version_name,
      download_url: release.download_url,
      sha256_checksum: release.sha256_checksum,
      mandatory: Boolean(release.mandatory),
      published_at: release.created_at,
    },
  };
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
