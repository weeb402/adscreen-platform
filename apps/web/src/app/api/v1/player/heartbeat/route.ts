import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken } from "@/lib/device/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyDeviceToken(req);
    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error.code, message: auth.error.message },
        { status: auth.error.status }
      );
    }

    const { device } = auth;
    const body = await req.json().catch(() => ({}));
    const nowIso = new Date().toISOString();

    const supabase = createAdminClient();

    const updateData: Record<string, unknown> = {
      last_seen_at: nowIso,
    };

    if (typeof body.kioskActive === "boolean") updateData.kiosk_active = body.kioskActive;
    if (body.currentItem) updateData.current_item = body.currentItem;
    if (body.appVersion) updateData.app_version = String(body.appVersion);

    const { data: latestDev, error: updateError } = await supabase
      .from("devices")
      .update(updateData)
      .eq("id", device.id)
      .eq("org_id", device.org_id)
      .select("id, name, paused, kiosk_desired, status")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: "DB_ERROR", message: updateError.message },
        { status: 500 }
      );
    }

    const { data: commands, error: cmdError } = await supabase
      .from("device_commands")
      .select("id, type, payload, created_at, expires_at")
      .eq("device_id", device.id)
      .eq("org_id", device.org_id)
      .eq("status", "pending")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: true });

    if (cmdError) {
      console.warn("Heartbeat commands query notice:", cmdError.message);
    }

    if (commands && commands.length > 0) {
      const commandIds = commands.map((c) => c.id);
      await supabase
        .from("device_commands")
        .update({
          status: "delivered",
          delivered_at: nowIso,
        })
        .in("id", commandIds)
        .eq("device_id", device.id)
        .eq("org_id", device.org_id);
    }

    return NextResponse.json({
      success: true,
      serverTime: nowIso,
      deviceId: device.id,
      paused: !!latestDev?.paused,
      kioskDesired: latestDev?.kiosk_desired !== false,
      deviceStatus: latestDev?.status || "active",
      deviceName: latestDev?.name || device.name,
      commands: commands || [],
    });
  } catch (err: unknown) {
    console.error("Player heartbeat error:", err);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Heartbeat error" },
      { status: 500 }
    );
  }
}
