import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  parseDeviceAuthHeaders,
  evaluateDeviceCredential,
  type DeviceAuthFailure,
} from "./auth-core";

export * from "./crypto";
export * from "./auth-core";

export type DeviceRecord = {
  id: string;
  org_id: string;
  status: string;
  name: string;
  paused?: boolean;
  kiosk_desired?: boolean;
};

export type DeviceAuthSuccess = {
  device: DeviceRecord;
  deviceId: string;
  orgId: string;
  deviceSecret: string;
};

export type DeviceAuthResult = DeviceAuthSuccess | DeviceAuthFailure;

/**
 * Authenticates a device request using the service-role client so that
 * device_credentials / devices can be read even though RLS intentionally
 * grants clients no access to those tables.
 */
export async function authenticateDeviceHeaders(
  authHeader: string | null,
  deviceIdHeader: string | null
): Promise<DeviceAuthResult> {
  const parsed = parseDeviceAuthHeaders(authHeader, deviceIdHeader);
  if ("error" in parsed) return parsed;

  const supabase = createAdminClient();

  const [deviceRes, credsRes] = await Promise.all([
    supabase
      .from("devices")
      .select("id, org_id, status, name, paused, kiosk_desired")
      .eq("id", parsed.deviceId)
      .maybeSingle(),
    supabase
      .from("device_credentials")
      .select("secret_hash, revoked_at")
      .eq("device_id", parsed.deviceId)
      .maybeSingle(),
  ]);

  if (deviceRes.error || credsRes.error) {
    return {
      error: {
        code: "AUTH_BACKEND_ERROR",
        message: deviceRes.error?.message || credsRes.error?.message || "Device authentication failed",
        status: 500,
      },
    };
  }

  const evaluation = evaluateDeviceCredential({
    device: deviceRes.data,
    credential: credsRes.data,
    deviceSecret: parsed.deviceSecret,
  });

  if (!evaluation.ok) {
    return {
      error: {
        code: evaluation.code,
        message: evaluation.message,
        status: evaluation.status,
      },
    };
  }

  const device = deviceRes.data as DeviceRecord;

  return {
    device,
    deviceId: device.id,
    orgId: device.org_id,
    deviceSecret: parsed.deviceSecret,
  };
}

/**
 * Primary entry point for authenticated /api/v1/device/* routes.
 */
export async function verifyDeviceToken(request: NextRequest): Promise<DeviceAuthResult> {
  const headerAuth = request.headers.get("authorization");
  const headerDeviceId = request.headers.get("x-device-id");

  if (headerAuth) {
    return authenticateDeviceHeaders(headerAuth, headerDeviceId);
  }

  // Media downloads from Android players may not include custom auth headers.
  // Allow device auth via query params as a fallback for same-origin proxy URLs.
  const token =
    request.nextUrl.searchParams.get("token") ||
    request.nextUrl.searchParams.get("device_token");
  const deviceId =
    request.nextUrl.searchParams.get("device_id") ||
    request.nextUrl.searchParams.get("x-device-id");

  if (token) {
    const authHeader = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
    return authenticateDeviceHeaders(authHeader, deviceId);
  }

  return authenticateDeviceHeaders(headerAuth, headerDeviceId);
}

/**
 * Backwards-compatible helper retained for callers that already have the
 * raw headers (web player routes).
 */
export async function authenticateDeviceRequest(
  authHeader: string | null,
  deviceIdHeader: string | null
): Promise<DeviceAuthResult> {
  return authenticateDeviceHeaders(authHeader, deviceIdHeader);
}

/**
 * Canonical device error body. A 401 means the credential is gone (the screen
 * was unpaired or its secret was rotated), so Android clients can safely wipe
 * their local enrollment and return to the pairing screen.
 */
export function deviceAuthErrorPayload(auth: DeviceAuthFailure) {
  return {
    error: auth.error,
    ...(auth.error.status === 401 ? { unpaired: true } : {}),
  };
}
