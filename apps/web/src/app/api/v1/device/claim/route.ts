import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  hashSha256,
  requireRecoveryMasterSecret,
  deriveDeviceRecoveryKey,
  normalizePairingCode,
} from "@/lib/device/crypto";
import { checkScreenCapacity } from "@/lib/db/quotas";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function normalizeDevicePlatform(value: unknown): "android" | "windows" | "ios" | "other" {
  const raw = asTrimmedString(value)?.toLowerCase() || "";
  if (raw.includes("win")) return "windows";
  if (raw.includes("andr")) return "android";
  if (raw.includes("ios") || raw.includes("mac") || raw.includes("ipad")) return "ios";
  return "other";
}

/**
 * Increments the failed-verification counter for a pairing code. Best-effort:
 * the authoritative single-use guarantee is the conditional UPDATE below.
 */
async function recordFailedAttempt(
  supabase: ReturnType<typeof createAdminClient>,
  codeId: string,
  currentAttempts: unknown
): Promise<void> {
  const attempts = Number(currentAttempts || 0);
  await supabase
    .from("pairing_codes")
    .update({ attempts: Number.isFinite(attempts) ? attempts + 1 : 1 })
    .eq("id", codeId);
}

/**
 * Canonical unauthenticated pairing exchange for every player platform.
 *
 * Uses the service-role client because pairing_codes and device_credentials
 * have no anon/authenticated RLS policies. The pairing code is claimed with a
 * conditional UPDATE (used_at IS NULL + not expired), so a code can only ever
 * be redeemed once even under concurrent requests.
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

    const body = asRecord(await request.json().catch(() => ({})));
    const normalized = normalizePairingCode(
      String(body.pairing_code || body.code || body.pin || "")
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

    if (Number(codeRecord.attempts || 0) >= 5) {
      await recordFailedAttempt(supabase, codeRecord.id, codeRecord.attempts);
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
      await recordFailedAttempt(supabase, codeRecord.id, codeRecord.attempts);
      return NextResponse.json(
        { error: { code: "CODE_EXPIRED", message: "Pairing code has expired" } },
        { status: 410 }
      );
    }

    // 2. Verify the device is still enrollable BEFORE consuming the code.
    //    Revoked devices must never be able to mint fresh credentials.
    const { data: deviceRecord, error: deviceError } = await supabase
      .from("devices")
      .select("id, org_id, status, name")
      .eq("id", codeRecord.device_id)
      .eq("org_id", codeRecord.org_id)
      .maybeSingle();

    if (deviceError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: deviceError.message } },
        { status: 500 }
      );
    }

    if (!deviceRecord) {
      await recordFailedAttempt(supabase, codeRecord.id, codeRecord.attempts);
      return NextResponse.json(
        { error: { code: "DEVICE_NOT_FOUND", message: "Device no longer exists" } },
        { status: 404 }
      );
    }

    if (deviceRecord.status === "revoked") {
      await recordFailedAttempt(supabase, codeRecord.id, codeRecord.attempts);
      return NextResponse.json(
        { error: { code: "DEVICE_REVOKED", message: "Device has been revoked" } },
        { status: 403 }
      );
    }

    // Suspended orgs and over-quota accounts are blocked by checkScreenCapacity.
    const quota = await checkScreenCapacity(
      codeRecord.org_id,
      deviceRecord.status === "pending" ? 1 : 0
    );
    if (!quota.ok) {
      await recordFailedAttempt(supabase, codeRecord.id, codeRecord.attempts);
      return NextResponse.json(
        { error: { code: quota.code, message: quota.error } },
        { status: quota.status }
      );
    }

    // 3. Atomically claim the code and increment its attempt counter. If
    //    another request won the race this returns no row and we abort without
    //    issuing credentials.
    const { data: claimed, error: claimError } = await supabase
      .from("pairing_codes")
      .update({
        used_at: nowIso,
        attempts: Number(codeRecord.attempts || 0) + 1,
      })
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
      await recordFailedAttempt(supabase, codeRecord.id, codeRecord.attempts);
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

    // 4. Generate a 256-bit device secret and persist only its SHA-256 hash.
    const rawSecret = crypto.randomBytes(32).toString("hex");
    const secretHash = hashSha256(rawSecret);
    const recoveryKey = deriveDeviceRecoveryKey(
      requireRecoveryMasterSecret(),
      deviceRecord.id
    );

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

    // 5. Activate the device. kiosk_desired is persisted as well as returned so
    //    the next heartbeat never exits kiosk after re-enrollment.
    const hardwareInfo = asRecord(body.hardware_info);
    const deviceName =
      asTrimmedString(body.device_name) ||
      asTrimmedString(body.deviceName) ||
      asTrimmedString(hardwareInfo.device_name);
    const appVersion = asTrimmedString(body.app_version) || "1.0.0";
    const deviceUpdate: JsonRecord = {
      status: "active",
      kiosk_desired: true,
      last_seen_at: nowIso,
      last_heartbeat_at: nowIso,
    };
    if (deviceName) deviceUpdate.name = deviceName;
    if (appVersion) deviceUpdate.app_version = appVersion;
    if (Object.keys(hardwareInfo).length > 0) deviceUpdate.hardware_info = hardwareInfo;

    const { data: activated, error: activateError } = await supabase
      .from("devices")
      .update(deviceUpdate)
      .eq("id", deviceRecord.id)
      .eq("org_id", deviceRecord.org_id)
      .select("kiosk_desired")
      .maybeSingle();

    if (activateError || !activated) {
      return NextResponse.json(
        {
          error: {
            code: "DB_ERROR",
            message: activateError?.message || "Device could not be activated",
          },
        },
        { status: 500 }
      );
    }

    // The portal cache must reflect the newly active screen immediately.
    revalidatePath("/client");
    revalidatePath("/devices");
    revalidatePath(`/devices/${deviceRecord.id}`);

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
      kiosk_desired: activated.kiosk_desired !== false,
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
