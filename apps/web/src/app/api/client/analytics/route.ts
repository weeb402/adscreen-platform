import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getProofOfPlayAnalytics,
  normalizeRange,
  proofOfPlayCsv,
} from "@/lib/analytics/proof-of-play";
import { ENROLLED_DEVICE_STATUSES } from "@/lib/device/status";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { data: member, error: memberError } = await supabase
      .from("org_members")
      .select("org_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (memberError) {
      return NextResponse.json(
        { error: `Organization lookup failed: ${memberError.message}` },
        { status: 500 }
      );
    }
    if (!member?.org_id) {
      return NextResponse.json({ error: "Organization not found." }, { status: 403 });
    }

    const requestedDeviceId = request.nextUrl.searchParams.get("device_id");
    let deviceId: string | null = requestedDeviceId;
    if (requestedDeviceId) {
      const admin = createAdminClient();
      const { data: device, error: deviceError } = await admin
        .from("devices")
        .select("id")
        .eq("id", requestedDeviceId)
        .eq("org_id", member.org_id)
        .in("status", [...ENROLLED_DEVICE_STATUSES])
        .maybeSingle();
      if (deviceError) {
        return NextResponse.json(
          { error: `Screen lookup failed: ${deviceError.message}` },
          { status: 500 }
        );
      }
      if (!device) {
        return NextResponse.json(
          { error: "Screen not found in your organization." },
          { status: 403 }
        );
      }
    } else {
      deviceId = null;
    }

    const range = normalizeRange(request.nextUrl.searchParams.get("range"));
    const result = await getProofOfPlayAnalytics({
      orgId: member.org_id,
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
  } catch (err) {
    console.error("Client analytics error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load analytics" },
      { status: 500 }
    );
  }
}
