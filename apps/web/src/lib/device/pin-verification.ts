import type { SupabaseClient } from "@supabase/supabase-js";
import { byteaToBuffer, verifyPinPbkdf2 } from "./crypto";

/**
 * Verifies a device Exit PIN entirely on the server. The hash and salt never
 * leave the backend; clients only receive a boolean decision.
 */
export async function verifyDevicePin(
  supabase: SupabaseClient,
  deviceId: string,
  pin: string
): Promise<boolean> {
  if (!/^\d{4,12}$/.test(pin)) return false;

  const { data: policy, error } = await supabase
    .from("device_pin_policies")
    .select("pin_hash, salt, kdf, kdf_params")
    .eq("device_id", deviceId)
    .maybeSingle();

  if (error || !policy) return false;

  const salt = byteaToBuffer(policy.salt);
  const expectedHash = byteaToBuffer(policy.pin_hash);
  if (!salt || !expectedHash) return false;
  if (String(policy.kdf || "PBKDF2WithHmacSHA256") !== "PBKDF2WithHmacSHA256") {
    return false;
  }

  return verifyPinPbkdf2(
    pin,
    salt,
    expectedHash,
    policy.kdf_params as { iterations?: number; keyLength?: number } | null
  );
}
