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
    const commandId =
      typeof body.commandId === "string"
        ? body.commandId.trim()
        : typeof body.command_id === "string"
          ? body.command_id.trim()
          : "";
    const status = typeof body.status === "string" ? body.status.trim() : "acknowledged";
    const result = body.result || null;
    const errorMessage =
      typeof body.errorMessage === "string"
        ? body.errorMessage
        : typeof body.error_message === "string"
          ? body.error_message
          : null;

    if (!commandId) {
      return NextResponse.json(
        { error: "BAD_REQUEST", message: "commandId is required" },
        { status: 400 }
      );
    }

    const validStatuses = ["acknowledged", "succeeded", "failed"];
    const targetStatus = validStatuses.includes(status) ? status : "acknowledged";
    const nowIso = new Date().toISOString();

    const supabase = createAdminClient();

    const { data: command, error: updateError } = await supabase
      .from("device_commands")
      .update({
        status: targetStatus as "acknowledged" | "succeeded" | "failed",
        delivered_at: nowIso,
        acked_at: nowIso,
      })
      .eq("id", commandId)
      .eq("device_id", device.id)
      .eq("org_id", device.org_id)
      .select("id, type")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: "UPDATE_FAILED", message: updateError.message },
        { status: 500 }
      );
    }

    if (!command) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "Command not found for this device" },
        { status: 404 }
      );
    }

    // Persist every ack/error in device_events using the real schema.
    const idempotencyKey =
      typeof body.idempotency_key === "string" && body.idempotency_key.trim()
        ? `ack:${body.idempotency_key.trim()}`
        : `ack:${commandId}`;

    const { error: eventError } = await supabase.from("device_events").upsert(
      {
        org_id: device.org_id,
        device_id: device.id,
        idempotency_key: idempotencyKey,
        kind: errorMessage ? "command_error" : "command_ack",
        payload: {
          command_id: commandId,
          command_type: command.type,
          status: targetStatus,
          result,
          error_message: errorMessage,
        },
        occurred_at: nowIso,
      },
      { onConflict: "device_id,idempotency_key", ignoreDuplicates: true }
    );

    if (eventError) {
      return NextResponse.json(
        { error: "EVENT_INSERT_FAILED", message: eventError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      commandId,
      status: targetStatus,
    });
  } catch (err: unknown) {
    console.error("Player command ack error:", err);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Ack error" },
      { status: 500 }
    );
  }
}
