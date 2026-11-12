/**
 * Broadcasts an ultra-low latency command to one or more standee player devices
 * using Supabase Realtime HTTP Broadcast API (~50-150ms end-to-end delivery without
 * opening server-side WebSocket connections).
 */
export async function broadcastDeviceCommands(
  deviceIds: string[],
  type: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  if (!deviceIds || deviceIds.length === 0) return;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.warn("Missing Supabase env vars for Realtime HTTP broadcast");
    return;
  }

  try {
    const messages = deviceIds.map((deviceId) => ({
      topic: `standee_${deviceId}`,
      event: "device_command",
      payload: { type, ...payload, timestamp: Date.now() },
    }));

    const res = await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ messages }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`Realtime HTTP broadcast returned ${res.status}: ${errText}`);
    }
  } catch (err) {
    console.warn("Failed to broadcast device command via HTTP:", err);
  }
}

export async function broadcastDeviceCommand(
  deviceId: string,
  type: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  return broadcastDeviceCommands([deviceId], type, payload);
}
