import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  hashSha256,
  deriveDeviceRecoveryKey,
  normalizePairingCode,
} from "@/lib/device/auth";
import { checkScreenCapacity } from "@/lib/db/quotas";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

/**
 * Unauthenticated pairing exchange.
 *
 * Uses the service-role client because pairing_codes and device_credentials
 * have no anon/authenticated RLS policies. The pairing code is claimed with a
 * conditional UPDATE (used_at IS NULL + not expired) so a code can only ever
 * be redeemed once, even under concurrent requests.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`pair-claim:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many pairing attempts. Please try again later.",
          },
        },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const normalized = normalizePairingCode(
      (body.pairing_code || body.code || "").toString()
    );

    if (!normalized) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_CODE",
            message: "Pairing code must be 6 characters",
          },
        },
        { status: 400 }
      );
    }

    const codeLimit = checkRateLimit(
      `pair-claim:code:${normalized.compact}`,
      8,
      10 * 60 * 1000
    );
    if (!codeLimit.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many attempts for this pairing code. Please try again later.",
          },
        },
        { status: 429, headers: { "Retry-After": String(codeLimit.retryAfterSec) } }
      );
    }

    const hashFormatted = hashSha256(normalized.formatted);
    const hashCompact = hashSha256(normalized.compact);
    const supabase = createAdminClient();

    // 1. Look up either canonical hash. The portal stores both forms.
    const { data: codeRecord, error: codeError } = await supabase
      .from("pairing_codes")
      .select("id, org_id, device_id, expires_at, used_at, attempts")
      .in("code_hash", [hashFormatted, hashCompact])
      .order("expires_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (codeError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: codeError.message } },
        { status: 500 }
      );
    }

    if (!codeRecord) {
      return NextResponse.json(
        { error: { code: "INVALID_CODE", message: "Invalid pairing code" } },
        { status: 400 }
      );
    }

    if (codeRecord.attempts >= 5) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Pairing code has exceeded maximum verification attempts",
          },
        },
        { status: 429 }
      );
    }

    if (codeRecord.used_at) {
      return NextResponse.json(
        { error: { code: "CODE_REUSED", message: "Pairing code has already been redeemed" } },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    if (new Date(codeRecord.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: { code: "CODE_EXPIRED", message: "Pairing code has expired" } },
        { status: 410 }
      );
    }

    // Screen quota is checked before consuming the pairing code so an
    // over-quota activation can be retried after the plan is upgraded.
    const quota = await checkScreenCapacity(codeRecord.org_id, 0);
    if (!quota.ok) {
      return NextResponse.json(
        { error: { code: quota.code, message: quota.error } },
        { status: quota.status }
      );
    }

    // 2. Atomically claim the code. If another request won the race this
    // returns no row and we abort without issuing credentials.
    const { data: claimed, error: claimError } = await supabase
      .from("pairing_codes")
      .update({ used_at: nowIso })
      .eq("id", codeRecord.id)
      .is("used_at", null)
      .gt("expires_at", nowIso)
      .select("id, org_id, device_id")
      .maybeSingle();

    if (claimError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: claimError.message } },
        { status: 500 }
      );
    }

    if (!claimed) {
      return NextResponse.json(
        { error: { code: "CODE_REUSED", message: "Pairing code has already been redeemed" } },
        { status: 409 }
      );
    }

    // Invalidate any other outstanding code rows for this device as well.
    await supabase
      .from("pairing_codes")
      .update({ used_at: nowIso })
      .eq("device_id", claimed.device_id)
      .is("used_at", null);

    // 3. Verify the device still exists and is enrollable.
    const { data: deviceRecord, error: deviceError } = await supabase
      .from("devices")
      .select("id, org_id, status, name")
      .eq("id", claimed.device_id)
      .eq("org_id", claimed.org_id)
      .maybeSingle();

    if (deviceError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: deviceError.message } },
        { status: 500 }
      );
    }

    if (!deviceRecord) {
      return NextResponse.json(
        { error: { code: "DEVICE_NOT_FOUND", message: "Device no longer exists" } },
        { status: 404 }
      );
    }

    if (deviceRecord.status === "revoked") {
      return NextResponse.json(
        { error: { code: "DEVICE_REVOKED", message: "Device has been revoked" } },
        { status: 403 }
      );
    }

    // 4. Generate a 256-bit device secret and persist only its SHA-256 hash.
    const rawSecret = crypto.randomBytes(32).toString("hex");
    const secretHash = hashSha256(rawSecret);

    const masterSecret =
      process.env.RECOVERY_MASTER_SECRET ||
      "0000000000000000000000000000000000000000000000000000000000000000";
    const recoveryKey = deriveDeviceRecoveryKey(masterSecret, deviceRecord.id);

    const { error: credentialError } = await supabase
      .from("device_credentials")
      .upsert(
        {
          device_id: deviceRecord.id,
          secret_hash: secretHash,
          rotated_at: nowIso,
          revoked_at: null,
        },
        { onConflict: "device_id" }
      );

    if (credentialError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: credentialError.message } },
        { status: 500 }
      );
    }

    // 5. Activate the device.
    const { error: activateError } = await supabase
      .from("devices")
      .update({
        status: "active",
        last_seen_at: nowIso,
        last_heartbeat_at: nowIso,
      })
      .eq("id", deviceRecord.id)
      .eq("org_id", deviceRecord.org_id);

    if (activateError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: activateError.message } },
        { status: 500 }
      );
    }

    // 6. Return org config + non-secret PIN metadata.
    const [settingsRes, pinRes] = await Promise.all([
      supabase.from("app_settings").select("*").eq("org_id", deviceRecord.org_id).maybeSingle(),
      supabase
        .from("device_pin_policies")
        .select("kdf, kdf_params, version, max_attempts")
        .eq("device_id", deviceRecord.id)
        .maybeSingle(),
    ]);

    return NextResponse.json({
      device_id: deviceRecord.id,
      org_id: deviceRecord.org_id,
      device_secret: rawSecret,
      recovery_key: recoveryKey,
      kiosk_desired: true,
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
