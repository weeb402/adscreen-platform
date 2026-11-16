import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

export async function GET(request: NextRequest) {
  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

  const { data: policy, error } = await supabase
    .from("device_pin_policies")
    .select("version, kdf, kdf_params, salt, pin_hash, max_attempts, updated_at")
    .eq("device_id", device.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 500 });
  }

  if (!policy) {
    return NextResponse.json(
      { error: { code: "NO_POLICY", message: "No PIN policy configured for this device" } },
      { status: 404 }
    );
  }

  // Convert Postgres bytea to hex strings for the Android client.
  let saltHex = "";
  let pinHashHex = "";

  if (typeof policy.salt === "string") {
    saltHex = policy.salt.startsWith("\\x") ? policy.salt.slice(2) : policy.salt;
  } else if (Buffer.isBuffer(policy.salt)) {
    saltHex = (policy.salt as Buffer).toString("hex");
  }

  if (typeof policy.pin_hash === "string") {
    pinHashHex = policy.pin_hash.startsWith("\\x") ? policy.pin_hash.slice(2) : policy.pin_hash;
  } else if (Buffer.isBuffer(policy.pin_hash)) {
    pinHashHex = (policy.pin_hash as Buffer).toString("hex");
  }

  return NextResponse.json({
    version: policy.version,
    kdf: policy.kdf,
    kdf_params: policy.kdf_params,
    salt_hex: saltHex,
    pin_hash_hex: pinHashHex,
    max_attempts: policy.max_attempts,
    updated_at: policy.updated_at,
  });
}
