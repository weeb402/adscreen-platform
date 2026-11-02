import { createClient } from "@/lib/supabase/server";
import { hashSha256, timingSafeEqualStrings } from "./crypto";

export * from "./crypto";

/**
 * Authenticates a device request from headers:
 * - Authorization: Bearer <device_secret>
 * - X-Device-Id: <uuid>
 */
export async function authenticateDeviceRequest(
  authHeader: string | null,
  deviceIdHeader: string | null
): Promise<{ error?: { code: string; message: string; status: number }; device?: { id: string; org_id: string; status: string } }> {
  if (!authHeader || !authHeader.startsWith("Bearer ") || !deviceIdHeader) {
    return {
      error: { code: "UNAUTHORIZED", message: "Missing Authorization Bearer token or X-Device-Id header", status: 401 },
    };
  }

  const deviceSecret = authHeader.substring(7).trim();
  const deviceId = deviceIdHeader.trim();

  const supabase = await createClient();

  // Fetch device and credentials
  const [deviceRes, credsRes] = await Promise.all([
    supabase.from("devices").select("id, org_id, status").eq("id", deviceId).maybeSingle(),
    supabase.from("device_credentials").select("secret_hash, revoked_at").eq("device_id", deviceId).maybeSingle(),
  ]);

  if (!deviceRes.data || !credsRes.data) {
    return {
      error: { code: "UNAUTHORIZED", message: "Device not found or not enrolled", status: 401 },
    };
  }

  const device = deviceRes.data;
  const creds = credsRes.data;

  if (device.status === "revoked" || creds.revoked_at) {
    return {
      error: { code: "DEVICE_REVOKED", message: "Device credentials have been revoked", status: 401 },
    };
  }

  // Constant-time compare SHA-256 hash of provided secret
  const incomingHash = hashSha256(deviceSecret);
  const isValid = timingSafeEqualStrings(incomingHash, creds.secret_hash);

  if (!isValid) {
    return {
      error: { code: "INVALID_CREDENTIALS", message: "Invalid device secret", status: 401 },
    };
  }

  return { device };
}
