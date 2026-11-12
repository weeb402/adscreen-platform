import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  verifyDeviceToken,
  byteaToBuffer,
  verifyPinPbkdf2,
} from "@/lib/device/auth";
import { logAuditEvent } from "@/lib/db/saas-store";

export const dynamic = "force-dynamic";

// Basic per-device lockout to complement the DB max_attempts policy. Serverless
// instances are not shared, so this is defence-in-depth rather than the sole
// control (the DB policy remains the source of truth).
const failedAttempts = new Map<string, { count: number; lockedUntil: number }>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function isLockedOut(deviceId: string): boolean {
  const entry = failedAttempts.get(deviceId);
  if (!entry) return false;
  if (entry.lockedUntil <= Date.now()) {
    failedAttempts.delete(deviceId);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailure(deviceId: string): void {
  const existing = failedAttempts.get(deviceId);
  const count = (existing?.count || 0) + 1;
  failedAttempts.set(deviceId, {
    count,
    lockedUntil:
      count >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : existing?.lockedUntil || 0,
  });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyDeviceToken(req);
    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error.code, message: auth.error.message },
        { status: auth.error.status }
      );
    }

    const { device } = auth;
    const body = await req.json().catch(() => ({}));
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";

    if (!pin) {
      return NextResponse.json(
        { error: "PIN_REQUIRED", message: "PIN is required." },
        { status: 400 }
      );
    }

    if (isLockedOut(device.id)) {
      return NextResponse.json(
        { error: "PIN_LOCKED", message: "Too many failed attempts. Try again later." },
        { status: 429 }
      );
    }

    const admin = createAdminClient();

    const { data: pinPolicy, error: policyError } = await admin
      .from("device_pin_policies")
      .select("pin_hash, salt, kdf, kdf_params, max_attempts")
      .eq("device_id", device.id)
      .maybeSingle();

    const salt = byteaToBuffer(pinPolicy?.salt);
    const expectedHash = byteaToBuffer(pinPolicy?.pin_hash);

    const isValid =
      !policyError &&
      !!pinPolicy &&
      !!salt &&
      !!expectedHash &&
      String(pinPolicy.kdf || "PBKDF2WithHmacSHA256") === "PBKDF2WithHmacSHA256" &&
      verifyPinPbkdf2(
        pin,
        salt,
        expectedHash,
        pinPolicy.kdf_params as { iterations?: number; keyLength?: number } | null
      );

    await logAuditEvent({
      orgId: device.org_id,
      actorEmail: `device:${device.name}`,
      action: isValid ? "emergency_pin_unlocked" : "emergency_pin_failed",
      entityType: "device",
      entityId: device.id,
      metadata: { deviceId: device.id, success: isValid },
      ipAddress: req.headers.get("x-forwarded-for") || "device",
    });

    if (!isValid) {
      recordFailure(device.id);
      return NextResponse.json(
        {
          error: "INVALID_PIN",
          message: "Emergency unlock rejected. Invalid PIN.",
        },
        { status: 401 }
      );
    }

    failedAttempts.delete(device.id);

    // Exit kiosk: clear the desired flag too so the next heartbeat does not
    // immediately force the device back into kiosk mode.
    const { error: updateError } = await admin
      .from("devices")
      .update({ kiosk_active: false, kiosk_desired: false, paused: false })
      .eq("id", device.id)
      .eq("org_id", device.org_id);

    if (updateError) {
      return NextResponse.json(
        { error: "INTERNAL_ERROR", message: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, message: "Screen unlocked." });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Unlock failed.",
      },
      { status: 500 }
    );
  }
}
