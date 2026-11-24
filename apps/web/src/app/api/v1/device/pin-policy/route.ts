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

  // Deliberately select no salt/hash. PIN verification happens server-side at
  // /api/v1/device/pin/verify; revealing KDF material enables offline attacks.
  const { data: policy, error } = await supabase
    .from("device_pin_policies")
    .select("version, kdf, kdf_params, max_attempts, updated_at")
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

  return NextResponse.json({
    version: policy.version,
    kdf: policy.kdf,
    kdf_params: policy.kdf_params,
    max_attempts: policy.max_attempts,
    updated_at: policy.updated_at,
    verify_endpoint: "/api/v1/device/pin/verify",
  });
}
