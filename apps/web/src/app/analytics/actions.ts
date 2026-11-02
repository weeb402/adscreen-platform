"use server";

import { createClient } from "@/lib/supabase/server";

export async function getAnalyticsSummary(rangeDays = 7) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member } = await supabase
    .from("organization_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return null;

  const sinceDate = new Date(Date.now() - rangeDays * 24 * 3600 * 1000).toISOString();

  // 1. Fetch recent playback logs
  const { data: logs, error } = await supabase
    .from("playback_logs")
    .select(`
      id,
      started_at,
      duration_ms,
      completed,
      media_assets (
        id,
        title,
        type
      ),
      devices (
        id,
        name
      ),
      campaigns (
        id,
        name
      )
    `)
    .eq("org_id", member.org_id)
    .gte("started_at", sinceDate)
    .order("started_at", { ascending: false })
    .limit(500);

  if (error || !logs) {
    return {
      total_plays: 0,
      total_duration_hours: 0,
      active_screens_count: 0,
      recent_logs: [],
      top_media: [],
      daily_breakdown: [],
    };
  }

  const totalPlays = logs.length;
  const totalDurationMs = logs.reduce((acc, log) => acc + (log.duration_ms || 0), 0);
  const totalDurationHours = Number((totalDurationMs / (1000 * 3600)).toFixed(1));

  // Count unique screens
  const uniqueDevices = new Set(logs.map((l) => (l.devices as any)?.id).filter(Boolean));

  // Group by Media
  const mediaCountMap = new Map<string, { title: string; type: string; plays: number; duration_ms: number }>();
  logs.forEach((log) => {
    const m = log.media_assets as any;
    if (m && m.id) {
      const existing = mediaCountMap.get(m.id) || { title: m.title || "Untitled", type: m.type, plays: 0, duration_ms: 0 };
      existing.plays += 1;
      existing.duration_ms += log.duration_ms || 0;
      mediaCountMap.set(m.id, existing);
    }
  });

  const topMedia = Array.from(mediaCountMap.entries())
    .map(([id, data]) => ({ id, ...data }))
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 5);

  // Group by Day for chart
  const dayMap = new Map<string, { plays: number; hours: number }>();
  logs.forEach((log) => {
    const day = log.started_at.split("T")[0];
    const existing = dayMap.get(day) || { plays: 0, hours: 0 };
    existing.plays += 1;
    existing.hours += (log.duration_ms || 0) / (1000 * 3600);
    dayMap.set(day, existing);
  });

  const dailyBreakdown = Array.from(dayMap.entries())
    .map(([day, stats]) => ({
      day,
      plays: stats.plays,
      hours: Number(stats.hours.toFixed(1)),
    }))
    .sort((a, b) => a.day.localeCompare(b.day));

  return {
    total_plays: totalPlays,
    total_duration_hours: totalDurationHours,
    active_screens_count: uniqueDevices.size,
    recent_logs: logs.slice(0, 50),
    top_media: topMedia,
    daily_breakdown: dailyBreakdown,
  };
}

export async function exportPlaybackCsv() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required" };

  const { data: member } = await supabase
    .from("organization_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return { error: "Organization required" };

  const { data: logs, error } = await supabase
    .from("playback_logs")
    .select(`
      id,
      started_at,
      duration_ms,
      completed,
      media_assets (
        title
      ),
      devices (
        name
      ),
      campaigns (
        name
      )
    `)
    .eq("org_id", member.org_id)
    .order("started_at", { ascending: false })
    .limit(1000);

  if (error || !logs) {
    return { error: error?.message || "Failed to export data" };
  }

  // Construct CSV
  const header = ["Timestamp", "Device", "Campaign", "Media Asset", "Duration (sec)", "Completed"];
  const rows = logs.map((l) => [
    `"${l.started_at}"`,
    `"${(l.devices as any)?.name || "Unknown"}"`,
    `"${(l.campaigns as any)?.name || "Direct / Fallback"}"`,
    `"${(l.media_assets as any)?.title || "Unknown"}"`,
    Math.round(l.duration_ms / 1000),
    l.completed ? "Yes" : "No",
  ]);

  const csvContent = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
  return { success: true, csv: csvContent };
}
