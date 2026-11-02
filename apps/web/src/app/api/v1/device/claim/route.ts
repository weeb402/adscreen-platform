import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { hashSha256, deriveDeviceRecoveryKey } from "@/lib/device/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const pairingCode = (body.pairing_code || body.code || "").toString().trim().toUpperCase();

    if (!pairingCode || pairingCode.length < 6) {
      return NextResponse.json(
        { error: { code: "INVALID_CODE", message: "Pairing code must be at least 6 characters" } },
        { status: 400 }
      );
    }

    const codeHash = hashSha256(pairingCode);
    const supabase = await createClient();

    // 1. Look up pairing code
    const { data: codeRecord, error: codeError } = await supabase
      .from("pairing_codes")
      .select("id, org_id, device_id, expires_at, used_at, attempts")
      .eq("code_hash", codeHash)
      .maybeSingle();

    if (codeError || !codeRecord) {
      return NextResponse.json(
        { error: { code: "INVALID_CODE", message: "Invalid pairing code" } },
        { status: 400 }
      );
    }

    // Rate limiting / Lockout (max 5 attempts)
    if (codeRecord.attempts >= 5) {
      return NextResponse.json(
        { error: { code: "RATE_LIMITED", message: "Pairing code has exceeded maximum verification attempts" } },
        { status: 429 }
      );
    }

    // Check expiration
    if (new Date(codeRecord.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: { code: "CODE_EXPIRED", message: "Pairing code has expired" } },
        { status: 410 }
      );
    }

    // Check if already used
    if (codeRecord.used_at) {
      return NextResponse.json(
        { error: { code: "CODE_REUSED", message: "Pairing code has already been redeemed" } },
        { status: 409 }
      );
    }

    // 2. Generate 256-bit cryptographically secure device secret
    const rawSecret = crypto.randomBytes(32).toString("hex");
    const secretHash = hashSha256(rawSecret);

    // 3. Derive device recovery key via HKDF
    const masterSecret = process.env.RECOVERY_MASTER_SECRET || "0000000000000000000000000000000000000000000000000000000000000000";
    const recoveryKey = deriveDeviceRecoveryKey(masterSecret, codeRecord.device_id);

    // 4. Mark pairing code used
    await supabase
      .from("pairing_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("id", codeRecord.id);

    // 5. Upsert device credentials
    await supabase.from("device_credentials").upsert({
      device_id: codeRecord.device_id,
      secret_hash: secretHash,
      rotated_at: new Date().toISOString(),
    });

    // 6. Set device active
    await supabase
      .from("devices")
      .update({
        status: "active",
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", codeRecord.device_id);

    // 7. Fetch app settings and PIN policy
    const [settingsRes, pinRes] = await Promise.all([
      supabase.from("app_settings").select("*").eq("org_id", codeRecord.org_id).maybeSingle(),
      supabase.from("device_pin_policies").select("kdf, kdf_params, version, max_attempts").eq("device_id", codeRecord.device_id).maybeSingle(),
    ]);

    // Return credentials once
    return NextResponse.json({
      device_id: codeRecord.device_id,
      org_id: codeRecord.org_id,
      device_secret: rawSecret,
      recovery_key: recoveryKey,
      config: {
        heartbeat_seconds: settingsRes.data?.heartbeat_seconds || 300,
        cache_cap_mb: settingsRes.data?.cache_cap_mb || 1024,
      },
      pin_policy: pinRes.data || {
        kdf: "PBKDF2WithHmacSHA256",
        version: 1,
        max_attempts: 5,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: { code: "SERVER_ERROR", message } }, { status: 500 });
  }
}
