import { NextRequest, NextResponse } from "next/server";
import { POST as claimDevice } from "@/app/api/v1/device/claim/route";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePairingCode } from "@/lib/device/crypto";

export const dynamic = "force-dynamic";

/**
 * Legacy Windows-player pairing adapter.
 *
 * All code verification, rate limiting, credential rotation and device
 * activation now happen in the canonical /api/v1/device/claim handler. This
 * route only translates the old request/response shape so there is a single
 * atomic enrollment path.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const rawPin = typeof b.pin === "string" ? b.pin.trim() : "";
    const normalizedPin = normalizePairingCode(rawPin);

    if (!normalizedPin) {
      return NextResponse.json(
        {
          error: "INVALID_PIN",
          message: rawPin
            ? "Pairing code must be 6 characters"
            : "Pairing code is required.",
        },
        { status: 400 }
      );
    }

    const platform = typeof b.platform === "string" ? b.platform.trim().toLowerCase() : "windows";
    const osVersion = typeof b.osVersion === "string" ? b.osVersion.trim() : "";
    const appVersion = typeof b.appVersion === "string" ? b.appVersion.trim() : "1.0.0";
    const resolution = typeof b.resolution === "string" ? b.resolution.trim() : "1920x1080";
    const deviceName = typeof b.deviceName === "string" ? b.deviceName.trim() : "";

    const headers = new Headers(req.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");

    const forwardedRequest = new NextRequest(req.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        pairing_code: normalizedPin.compact,
        app_version: appVersion,
        device_name: deviceName || undefined,
        hardware_info: {
          platform,
          os_version: osVersion,
          resolution,
          device_name: deviceName,
        },
      }),
    });

    const claimResponse = await claimDevice(forwardedRequest);
    const claimPayload = await claimResponse.json();

    if (!claimResponse.ok) {
      const upstreamError = claimPayload?.error;
      const code =
        typeof upstreamError === "string"
          ? upstreamError
          : typeof upstreamError?.code === "string"
            ? upstreamError.code
            : "PAIR_FAILED";
      const message =
        (typeof upstreamError === "object" && typeof upstreamError?.message === "string"
          ? upstreamError.message
          : null) ||
        (typeof claimPayload?.message === "string" ? claimPayload.message : "Pairing failed.");
      const retryAfter = claimResponse.headers.get("Retry-After");
      return NextResponse.json(
        { error: code, message },
        {
          status: claimResponse.status,
          headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
        }
      );
    }

    const supabase = createAdminClient();
    const { data: org } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", claimPayload.org_id)
      .maybeSingle();
    const orgName = org?.name || "Your Network";

    return NextResponse.json({
      success: true,
      deviceId: claimPayload.device_id,
      deviceToken: claimPayload.device_secret,
      deviceName: deviceName || "",
      orgId: claimPayload.org_id,
      orgName,
      message: `Screen paired successfully to ${orgName}.`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Pairing failed unexpectedly.",
      },
      { status: 500 }
    );
  }
}
