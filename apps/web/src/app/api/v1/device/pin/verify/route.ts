import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  verifyDeviceToken,
  deviceAuthErrorPayload,
} from "@/lib/device/auth";
import { verifyDevicePin } from "@/lib/device/pin-verification";
import { logAuditEvent } from "@/lib/db/saas-store";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Authenticated server-side verification for the standard Exit PIN.
 * Unlike /api/v1/player/emergency-unlock this endpoint never changes kiosk
 * state; the caller decides whether to exit after a successful verification.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const ip = getClientIp(request);
  const limit = checkRateLimit(
    `device-pin-verify:${device.id}:${ip}`,
    5,
    15 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: { code: "PIN_LOCKED", message: "Too many failed PIN attempts. Try again later." },
        locked: true,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";

    if (!pin) {
      return NextResponse.json(
        { error: { code: "PIN_REQUIRED", message: "PIN is required." } },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const valid = await verifyDevicePin(supabase, device.id, pin);

    await logAuditEvent({
      orgId: device.org_id,
      actorEmail: `device:${device.name}`,
      action: valid ? "device_pin_verified" : "device_pin_failed",
      entityType: "device",
      entityId: device.id,
      metadata: { deviceId: device.id, success: valid },
      ipAddress: ip,
    });

    if (!valid) {
      return NextResponse.json(
        { error: { code: "INVALID_PIN", message: "Invalid PIN." }, valid: false },
        { status: 401 }
      );
    }

    return NextResponse.json({ valid: true });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: err instanceof Error ? err.message : "PIN verification failed.",
        },
      },
      { status: 500 }
    );
  }
}
