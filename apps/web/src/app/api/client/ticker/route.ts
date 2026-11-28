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

type DeviceTickerRow = {
  id: string;
  hardware_info: unknown;
  group_id?: string | null;
  ticker_enabled?: boolean | null;
  ticker_text?: string | null;
  ticker_bg_color?: string | null;
  ticker_text_color?: string | null;
  ticker_speed?: string | null;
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
    bg_color: normalizeTickerColor(body.ticker_bg_color ?? body.bg_color, fallback.bg_color),
    text_color: normalizeTickerColor(
      body.ticker_text_color ?? body.text_color,
      fallback.text_color
    ),
    speed: normalizeTickerSpeed(body.ticker_speed ?? body.speed ?? fallback.speed),
  };
}

function tickerFromRow(row: DeviceTickerRow): TickerConfig {
  const base = getTickerFromHardwareInfo(row.hardware_info, DEFAULT_TICKER_CONFIG);
  return {
    enabled:
      typeof row.ticker_enabled === "boolean" ? row.ticker_enabled : base.enabled,
    text:
      typeof row.ticker_text === "string" ? row.ticker_text.slice(0, 300) : base.text,
    bg_color: normalizeTickerColor(row.ticker_bg_color, base.bg_color),
    text_color: normalizeTickerColor(row.ticker_text_color, base.text_color),
    speed: normalizeTickerSpeed(row.ticker_speed ?? base.speed),
  };
}

async function loadTickerRows(request: NextRequest | null): Promise<{
  rows: DeviceTickerRow[];
  supabase: Awaited<ReturnType<typeof createClient>>;
  admin: ReturnType<typeof createAdminClient>;
  user: { id: string };
  orgId: string;
} | { error: string; status: number }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Authentication required.", status: 401 };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}`, status: 500 };
  }
  if (!member?.org_id) return { error: "Organization not found.", status: 403 };

  const admin = createAdminClient();
  const requestedIds = request
    ? request.nextUrl.searchParams.getAll("screenIds").flatMap((value) => value.split(","))
    : [];
  const screenIds = Array.from(
    new Set(requestedIds.filter((id) => typeof id === "string" && id.length > 0))
  );

  const fullColumns =
    "id, hardware_info, group_id, ticker_enabled, ticker_text, ticker_bg_color, ticker_text_color, ticker_speed";
  let query = admin.from("devices").select(fullColumns).eq("org_id", member.org_id);
  if (screenIds.length > 0) query = query.in("id", screenIds);
  let result = await query;

  if (result.error) {
    // Backwards compatibility with environments where the new columns are not
    // present yet: the JSONB mirror still carries the full ticker config.
    let legacy = admin
      .from("devices")
      .select("id, hardware_info, group_id")
      .eq("org_id", member.org_id);
    if (screenIds.length > 0) legacy = legacy.in("id", screenIds);
    result = (await legacy) as unknown as typeof result;
  }

  if (result.error) return { error: result.error.message, status: 500 };
  return {
    rows: (result.data ?? []) as DeviceTickerRow[],
    supabase,
    admin,
    user: { id: user.id },
    orgId: member.org_id,
  };
}

/** Hydrates the /client ticker editor on every page load / refresh. */
export async function GET(request: NextRequest) {
  try {
    const loaded = await loadTickerRows(request);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }

    const rows = loaded.rows;
    const preferred =
      rows.find((row) => {
        const ticker = tickerFromRow(row);
        return ticker.enabled && ticker.text.trim().length > 0;
      }) ?? rows.find((row) => tickerFromRow(row).text.trim().length > 0) ?? rows[0];
    const ticker = preferred
      ? tickerFromRow(preferred)
      : { ...DEFAULT_TICKER_CONFIG };

    return NextResponse.json(
      {
        ticker,
        ticker_enabled: ticker.enabled,
        ticker_text: ticker.text,
        ticker_speed: ticker.speed,
        updated: rows.length,
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load ticker." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const loaded = await loadTickerRows(null);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }
    const { rows, admin, orgId, user } = loaded;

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

    const selected =
      target === "all"
        ? rows
        : rows.filter((row) => screenIds.includes(row.id));

    if (selected.length === 0) {
      return NextResponse.json({ error: "No valid screens found." }, { status: 404 });
    }

    // If targeting selected screens, reject unknown/unowned IDs.
    if (target === "selected") {
      const found = new Set(selected.map((d) => d.id));
      const missing = screenIds.filter((id) => !found.has(id));
      if (missing.length > 0) {
        return NextResponse.json({ error: "One or more selected screens are invalid." }, { status: 403 });
      }
    }

    const fallbackTicker = tickerFromRow(selected[0]);
    const ticker = parseTickerFromBody(body, fallbackTicker);
    const columnUpdate = {
      ticker_enabled: ticker.enabled,
      ticker_text: ticker.text,
      ticker_bg_color: ticker.bg_color,
      ticker_text_color: ticker.text_color,
      ticker_speed: ticker.speed,
    };

    for (const device of selected) {
      const merged = mergeTickerIntoHardwareInfo(device.hardware_info, ticker);
      const update = { hardware_info: merged, ...columnUpdate };
      const { error: updateError } = await admin
        .from("devices")
        .update(update)
        .eq("id", device.id)
        .eq("org_id", orgId);
      if (updateError) {
        // Legacy schema: still persist the full config in the JSONB mirror.
        const legacy = await admin
          .from("devices")
          .update({ hardware_info: merged })
          .eq("id", device.id)
          .eq("org_id", orgId);
        if (legacy.error) {
          return NextResponse.json({ error: legacy.error.message }, { status: 500 });
        }
      }
    }

    // Keep group-level defaults aligned when the screens belong to a group.
    const groupIds = Array.from(
      new Set(selected.map((d) => d.group_id).filter((id): id is string => typeof id === "string"))
    );
    if (groupIds.length > 0) {
      await admin
        .from("device_groups")
        .update(columnUpdate)
        .eq("org_id", orgId)
        .in("id", groupIds);
    }

    revalidatePath("/client");

    return NextResponse.json({
      success: true,
      updated: selected.length,
      ticker,
      ticker_enabled: ticker.enabled,
      ticker_text: ticker.text,
      actor: user.id,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update ticker." },
      { status: 500 }
    );
  }
}
