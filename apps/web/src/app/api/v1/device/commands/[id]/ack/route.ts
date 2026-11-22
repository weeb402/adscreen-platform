import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyDeviceToken, deviceAuthErrorPayload } from "@/lib/device/auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: commandId } = await params;

  const auth = await verifyDeviceToken(request);
  if ("error" in auth) {
    return NextResponse.json(deviceAuthErrorPayload(auth), {
      status: auth.error.status,
    });
  }

  const { device } = auth;
  const supabase = createAdminClient();

  try {
    const body = await request.json().catch(() => ({}));
    const status = body.status === "succeeded" ? "succeeded" : "failed";
    const resultMessage =
      typeof body.result_message === "string" ? body.result_message : null;
    const nowIso = new Date().toISOString();

    // Update the command only if it belongs to this device in this org.
    const { data, error } = await supabase
      .from("device_commands")
      .update({
        status,
        result_message: resultMessage,
        delivered_at: nowIso,
        acked_at: nowIso,
      })
      .eq("id", commandId)
      .eq("device_id", device.id)
      .eq("org_id", device.org_id)
      .select()
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: error.message } },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Command not found or does not belong to device",
          },
        },
        { status: 404 }
      );
    }

    // Persist telemetry acknowledgement in device_events. This table has no
    // client policies; the service-role client is required.
    const idempotencyKey =
      typeof body.idempotency_key === "string" && body.idempotency_key.trim()
        ? `ack:${body.idempotency_key.trim()}`
        : `ack:${commandId}`;

    const { error: eventError } = await supabase.from("device_events").upsert(
      {
        org_id: device.org_id,
        device_id: device.id,
        idempotency_key: idempotencyKey,
        kind: "command_ack",
        payload: {
          command_id: commandId,
          command_type: data.type,
          status,
          result_message: resultMessage,
        },
        occurred_at: nowIso,
      },
      { onConflict: "device_id,idempotency_key", ignoreDuplicates: true }
    );

    if (eventError) {
      return NextResponse.json(
        {
          error: {
            code: "EVENT_INSERT_FAILED",
            message: `Acknowledgement event could not be persisted: ${eventError.message}`,
          },
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, command: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed request body";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
