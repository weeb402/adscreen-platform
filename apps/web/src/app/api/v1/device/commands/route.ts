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
  const nowIso = new Date().toISOString();

  // Fetch pending, unexpired commands scoped to the authenticated device.
  const { data: commands, error } = await supabase
    .from("device_commands")
    .select("id, type, payload, created_at, expires_at")
    .eq("device_id", device.id)
    .eq("org_id", device.org_id)
    .eq("status", "pending")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 500 });
  }

  // Mark retrieved commands as 'delivered' (still scoped by device + org).
  if (commands && commands.length > 0) {
    const ids = commands.map((c) => c.id);
    const { error: deliverError } = await supabase
      .from("device_commands")
      .update({
        status: "delivered",
        delivered_at: nowIso,
      })
      .in("id", ids)
      .eq("device_id", device.id)
      .eq("org_id", device.org_id);

    if (deliverError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: deliverError.message } },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ commands: commands || [] });
}
