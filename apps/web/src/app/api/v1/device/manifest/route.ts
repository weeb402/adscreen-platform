import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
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

  // Resolve manifest via database stored procedure (single source of truth)
  const { data: manifest, error: rpcError } = await supabase.rpc("resolve_device_manifest", {
    p_device_id: device.id,
  });

  if (rpcError || !manifest) {
    return NextResponse.json(
      { error: { code: "RESOLVER_ERROR", message: rpcError?.message || "Failed to resolve manifest" } },
      { status: 500 }
    );
  }

  // Compute ETag from manifest content
  const manifestString = JSON.stringify(manifest);
  const etag = `"${crypto.createHash("sha1").update(manifestString).digest("hex")}"`;

  // Check If-None-Match header
  const clientEtag = request.headers.get("if-none-match");
  if (clientEtag && clientEtag === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache, no-transform",
      },
    });
  }

  // Record last manifest sync on device
  await supabase
    .from("devices")
    .update({
      last_sync_at: new Date().toISOString(),
      last_manifest_etag: etag,
    })
    .eq("id", device.id);

  return NextResponse.json(manifest, {
    status: 200,
    headers: {
      ETag: etag,
      "Cache-Control": "private, no-cache, no-transform",
    },
  });
}
