import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateDeviceRequest } from "@/lib/device/auth";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const deviceIdHeader = request.headers.get("x-device-id");

  const auth = await authenticateDeviceRequest(authHeader, deviceIdHeader);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.error.status });
  }

  const device = auth.device!;
  const supabase = await createClient();

  const nowIso = new Date().toISOString();

  // Fetch pending, unexpired commands
  const { data: commands, error } = await supabase
    .from("device_commands")
    .select("id, type, payload, created_at, expires_at")
    .eq("device_id", device.id)
    .eq("status", "pending")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 500 });
  }

  // Mark retrieved commands as 'delivered'
  if (commands && commands.length > 0) {
    const ids = commands.map((c) => c.id);
    await supabase
      .from("device_commands")
      .update({
        status: "delivered",
        delivered_at: nowIso,
      })
      .in("id", ids);
  }

  return NextResponse.json({
    commands: commands || [],
  });
}
