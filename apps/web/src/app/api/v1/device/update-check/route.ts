import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

type UpdateRequest = {
  platform?: string;
  current_version_code?: number | string;
  app_version?: string;
};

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
    return { error: error.message };
  }

  if (!release) {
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
