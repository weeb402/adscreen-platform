import { hashSha256, timingSafeEqualStrings } from "./crypto.ts";
import { isEnrolledDeviceStatus } from "./status.ts";

export type DeviceAuthError = {
  code: string;
  message: string;
  status: number;
};

export type DeviceAuthFailure = { error: DeviceAuthError };

export type ParsedDeviceAuth =
  | { deviceId: string; deviceSecret: string }
  | DeviceAuthFailure;

export type DeviceCredentialEvaluation =
  | { ok: true }
  | { ok: false; code: string; message: string; status: number };

/**
 * Parses the device authorization headers.
 *
 * Supported formats:
 * - Authorization: Bearer <device_secret> + X-Device-Id: <uuid>
 * - Authorization: Bearer <device_id>:<device_secret>
 *
 * This module is intentionally free of Next.js/Supabase imports so it can be
 * unit tested directly with Node.
 */
export function parseDeviceAuthHeaders(
  authHeader: string | null,
  deviceIdHeader: string | null
): ParsedDeviceAuth {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      error: {
        code: "UNAUTHORIZED",
        message: "Missing Authorization Bearer token",
        status: 401,
      },
    };
  }

  let deviceSecret = authHeader.substring(7).trim();
  let deviceId = deviceIdHeader ? deviceIdHeader.trim() : "";

  // Support combined token format: "Bearer <deviceId>:<deviceSecret>"
  if (!deviceId && deviceSecret.includes(":")) {
    const separator = deviceSecret.indexOf(":");
    deviceId = deviceSecret.substring(0, separator).trim();
    deviceSecret = deviceSecret.substring(separator + 1).trim();
  }

  if (!deviceId) {
    return {
      error: {
        code: "UNAUTHORIZED",
        message: "Missing X-Device-Id header or combined device token",
        status: 401,
      },
    };
  }

  if (!deviceSecret) {
    return {
      error: {
        code: "UNAUTHORIZED",
        message: "Missing device secret",
        status: 401,
      },
    };
  }

  return { deviceId, deviceSecret };
}

/**
 * Pure credential evaluation. Kept separate from Supabase so it can be
 * unit tested without a live database.
 */
export function evaluateDeviceCredential(input: {
  device: { status: string } | null | undefined;
  credential: { secret_hash?: string | null; revoked_at?: string | null } | null | undefined;
  deviceSecret: string;
}): DeviceCredentialEvaluation {
  const { device, credential, deviceSecret } = input;

  if (!device || !credential?.secret_hash) {
    return {
      ok: false,
      code: "UNAUTHORIZED",
      message: "Device not found or not enrolled",
      status: 401,
    };
  }

  if (device.status === "revoked" || credential.revoked_at) {
    return {
      ok: false,
      code: "DEVICE_REVOKED",
      message: "Device credentials have been revoked",
      status: 401,
    };
  }

  if (!isEnrolledDeviceStatus(device.status)) {
    return {
      ok: false,
      code: "DEVICE_INACTIVE",
      message: "Device is not active. Complete pairing first.",
      status: 403,
    };
  }

  if (!deviceSecret) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "Missing device secret",
      status: 401,
    };
  }

  const incomingHash = hashSha256(deviceSecret);
  if (!timingSafeEqualStrings(incomingHash, credential.secret_hash)) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "Invalid device secret",
      status: 401,
    };
  }

  return { ok: true };
}
