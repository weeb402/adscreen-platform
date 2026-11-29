import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Lightweight internet reachability probe used by the Android player.
 *
 * It must answer even when Supabase is unavailable: `/api/health/diagnostics`
 * keeps the database matrix separately. `no-store` prevents a CDN or device
 * cache from turning a dead ISP link into a false "internet verified" result.
 */
export async function GET() {
  return NextResponse.json(
    { ok: true, serverTime: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
