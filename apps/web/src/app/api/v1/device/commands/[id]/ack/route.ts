import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateDeviceRequest } from "@/lib/device/auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: commandId } = await params;
  const authHeader = request.headers.get("authorization");
  const deviceIdHeader = request.headers.get("x-device-id");

  const auth = await authenticateDeviceRequest(authHeader, deviceIdHeader);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.error.status });
  }

  const device = auth.device!;
  const supabase = await createClient();

  try {
    const body = await request.json();
    const status = body.status === "succeeded" ? "succeeded" : "failed";
    const resultMessage = typeof body.result_message === "string" ? body.result_message : null;

    const { data, error } = await supabase
      .from("device_commands")
      .update({
        status,
        result_message: resultMessage,
        acked_at: new Date().toISOString(),
      })
      .eq("id", commandId)
      .eq("device_id", device.id)
      .select()
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Command not found or does not belong to device" } },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, command: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Malformed request body";
    return NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 });
  }
}
