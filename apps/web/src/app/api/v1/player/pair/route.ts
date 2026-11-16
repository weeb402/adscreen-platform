import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSha256, normalizePairingCode } from "@/lib/device/crypto";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`player-pair:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "TOO_MANY_ATTEMPTS", message: "Too many pairing attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawPin = typeof body.pin === "string" ? body.pin.trim() : "";
    const normalizedPin = normalizePairingCode(rawPin);
    const deviceName = typeof body.deviceName === "string" ? body.deviceName.trim() : "";
    const platform = typeof body.platform === "string" ? body.platform.trim().toLowerCase() : "windows";
    const osVersion = typeof body.osVersion === "string" ? body.osVersion.trim() : "";
    const appVersion = typeof body.appVersion === "string" ? body.appVersion.trim() : "1.0.0";
    const resolution = typeof body.resolution === "string" ? body.resolution.trim() : "1920x1080";

    if (!rawPin || !normalizedPin) {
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

    const codeLimit = checkRateLimit(
      `player-pair:code:${normalizedPin.compact}`,
      8,
      10 * 60 * 1000
    );
    if (!codeLimit.allowed) {
      return NextResponse.json(
        { error: "TOO_MANY_ATTEMPTS", message: "Too many attempts for this pairing code. Please try again later." },
        { status: 429, headers: { "Retry-After": String(codeLimit.retryAfterSec) } }
      );
    }

    const supabase = createAdminClient();

    // New codes are stored as a single compact hash. The normalized compact
    // form strips accidental whitespace/hyphens and uppercases the input.
    const candidateHashes = [hashSha256(normalizedPin.compact)];

    // Look for matching pairing code
    const { data: codes, error: codeQueryError } = await supabase
      .from("pairing_codes")
      .select("id, org_id, device_id, code_hash, expires_at, used_at, attempts")
      .in("code_hash", candidateHashes)
      .order("expires_at", { ascending: false })
      .limit(1);

    if (codeQueryError) {
      console.error("Pairing code query error:", codeQueryError);
      return NextResponse.json(
        { error: "SERVER_ERROR", message: "Failed to verify pairing code." },
        { status: 500 }
      );
    }

    const pairRecord = codes && codes.length > 0 ? codes[0] : null;

    if (!pairRecord) {
      return NextResponse.json(
        { error: "INVALID_PIN", message: "Invalid pairing code. Please check the code shown in your dashboard." },
        { status: 404 }
      );
    }

    // Rate-limiting check
    if (pairRecord.attempts >= 5) {
      return NextResponse.json(
        { error: "TOO_MANY_ATTEMPTS", message: "Too many failed pairing attempts for this code. Please generate a new code in your dashboard." },
        { status: 429 }
      );
    }

    // Single-use check
    if (pairRecord.used_at) {
      return NextResponse.json(
        { error: "ALREADY_USED", message: "This pairing code has already been used. Please generate a new one." },
        { status: 400 }
      );
    }

    // Expiration check
    const expiresAt = new Date(pairRecord.expires_at).getTime();
    if (Date.now() > expiresAt) {
      return NextResponse.json(
        { error: "EXPIRED_PIN", message: "This pairing code has expired. Please generate a fresh code in your dashboard." },
        { status: 400 }
      );
    }

    // Fetch associated device
    const { data: device, error: devError } = await supabase
      .from("devices")
      .select("id, org_id, name, status")
      .eq("id", pairRecord.device_id)
      .single();

    if (devError || !device) {
      console.error("Device fetch error in pair:", devError);
      return NextResponse.json(
        { error: "DEVICE_NOT_FOUND", message: "Associated screen display record was not found." },
        { status: 404 }
      );
    }

    // Fetch org name
    const { data: orgData } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", device.org_id)
      .maybeSingle();

    // Generate cryptographically secure device secret token
    const deviceToken = crypto.randomBytes(32).toString("hex");
    const secretHash = hashSha256(deviceToken);
    const nowIso = new Date().toISOString();

    // Store device credentials (upsert)
    const { error: credError } = await supabase
      .from("device_credentials")
      .upsert({
        device_id: device.id,
        secret_hash: secretHash,
        rotated_at: nowIso,
        revoked_at: null,
      });

    if (credError) {
      console.error("Credentials storage error:", credError);
      return NextResponse.json(
        { error: "SERVER_ERROR", message: "Failed to store device credentials." },
        { status: 500 }
      );
    }

    // Mark pairing code as used
    await supabase
      .from("pairing_codes")
      .update({ used_at: nowIso })
      .eq("id", pairRecord.id);

    // Map platform string to valid enum: 'android' | 'windows' | 'ios' | 'other'
    let mappedOs = "other";
    if (platform.includes("win")) mappedOs = "windows";
    else if (platform.includes("andr")) mappedOs = "android";
    else if (platform.includes("ios") || platform.includes("mac") || platform.includes("ipad")) mappedOs = "ios";

    const updatedName = deviceName || device.name;

    // Update device row
    await supabase
      .from("devices")
      .update({
        status: "active",
        name: updatedName,
        os: mappedOs as any,
        app_version: appVersion,
        hardware_info: {
          platform,
          osVersion,
          resolution,
          pairedAt: nowIso,
        },
        last_seen_at: nowIso,
        kiosk_active: true,
      })
      .eq("id", device.id);

    const orgName = orgData?.name || "Your Network";

    return NextResponse.json({
      success: true,
      deviceId: device.id,
      deviceToken,
      deviceName: updatedName,
      orgId: device.org_id,
      orgName,
      message: `Screen paired successfully to ${orgName}.`,
    });
  } catch (err: unknown) {
    console.error("Device pairing endpoint error:", err);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Pairing failed unexpectedly." },
      { status: 500 }
    );
  }
}
