import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_TICKER_CONFIG,
  getTickerFromHardwareInfo,
  mergeTickerIntoHardwareInfo,
  normalizeTickerColor,
  normalizeTickerSpeed,
  type TickerConfig,
} from "@/lib/media/client-ads";

export const dynamic = "force-dynamic";

type Body = {
  target?: "selected" | "all";
  screenIds?: string[];
  deviceIds?: string[];
  ticker_enabled?: boolean;
  enabled?: boolean;
  ticker_text?: string;
  text?: string;
  ticker_bg_color?: string;
  bg_color?: string;
  ticker_text_color?: string;
  text_color?: string;
  ticker_speed?: string;
  speed?: string;
};

function parseTickerFromBody(body: Body, fallback: TickerConfig): TickerConfig {
  const enabledRaw = body.ticker_enabled ?? body.enabled;
  const textRaw = body.ticker_text ?? body.text;
  const text =
    typeof textRaw === "string"
      ? textRaw.slice(0, 300)
      : fallback.text;

  return {
    enabled: typeof enabledRaw === "boolean" ? enabledRaw : fallback.enabled,
    text,
    bg_color: normalizeTickerColor(body.ticker_bg_color ?? body.bg_color, DEFAULT_TICKER_CONFIG.bg_color),
    text_color: normalizeTickerColor(
      body.ticker_text_color ?? body.text_color,
      DEFAULT_TICKER_CONFIG.text_color
    ),
    speed: normalizeTickerSpeed(body.ticker_speed ?? body.speed ?? fallback.speed),
  };
}

export async function POST(request: NextRequest) {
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

    const body = (await request.json().catch(() => ({}))) as Body;
    const target = body.target === "all" ? "all" : "selected";
    const requestedIds = Array.isArray(body.screenIds)
      ? body.screenIds
      : Array.isArray(body.deviceIds)
        ? body.deviceIds
        : [];
    const screenIds = Array.from(new Set(requestedIds.filter((id): id is string => typeof id === "string" && id.length > 0)));

    if (target === "selected" && screenIds.length === 0) {
      return NextResponse.json({ error: "Select at least one screen." }, { status: 400 });
    }

    const admin = createAdminClient();
    let query = admin
      .from("devices")
      .select("id, hardware_info")
      .eq("org_id", member.org_id);
    if (target === "selected") {
      query = query.in("id", screenIds);
    }
    const { data: devices, error: devicesError } = await query;
    if (devicesError) {
      return NextResponse.json({ error: devicesError.message }, { status: 500 });
    }

    const rows = (devices ?? []) as Array<{ id: string; hardware_info: unknown }>;
    if (rows.length === 0) {
      return NextResponse.json({ error: "No valid screens found." }, { status: 404 });
    }

    // If targeting selected screens, reject unknown/unowned IDs.
    if (target === "selected") {
      const found = new Set(rows.map((d) => d.id));
      const missing = screenIds.filter((id) => !found.has(id));
      if (missing.length > 0) {
        return NextResponse.json({ error: "One or more selected screens are invalid." }, { status: 403 });
      }
    }

    const fallbackTicker = getTickerFromHardwareInfo(rows[0]?.hardware_info, DEFAULT_TICKER_CONFIG);
    const ticker = parseTickerFromBody(body, fallbackTicker);

    for (const device of rows) {
      const merged = mergeTickerIntoHardwareInfo(device.hardware_info, ticker);
      const { error: updateError } = await admin
        .from("devices")
        .update({ hardware_info: merged })
        .eq("id", device.id)
        .eq("org_id", member.org_id);
      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
    }

    revalidatePath("/client");

    return NextResponse.json({
      success: true,
      updated: rows.length,
      ticker,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update ticker." },
      { status: 500 }
    );
  }
}
