import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/guards";
import {
  getProofOfPlayAnalytics,
  normalizeRange,
  proofOfPlayCsv,
} from "@/lib/analytics/proof-of-play";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const guard = await requireRole(["super_admin", "admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const range = normalizeRange(request.nextUrl.searchParams.get("range"));
  const orgId = request.nextUrl.searchParams.get("org_id");
  const deviceId = request.nextUrl.searchParams.get("device_id");

  const result = await getProofOfPlayAnalytics({
    orgId: orgId || null,
    deviceId,
    range,
  });

  if (request.nextUrl.searchParams.get("format") === "csv") {
    return new Response(proofOfPlayCsv(result), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="proof-of-play-${range}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
