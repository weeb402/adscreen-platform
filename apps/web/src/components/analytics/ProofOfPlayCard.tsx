"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Clock, Download, Monitor, Play, RefreshCw } from "lucide-react";

type Range = "today" | "7d" | "30d";

type PerAd = {
  mediaId: string;
  mediaTitle: string;
  mediaType: string;
  playCount: number;
  totalDurationMs: number;
  totalPlayMs: number;
  averagePlayMs: number;
};

type SessionHistory = {
  startedAt: string;
  endedAt: string | null;
  status: "online" | "offline";
  durationSeconds: number;
};

type PerScreen = {
  deviceId: string;
  deviceName: string;
  playCount: number;
  totalPlayMs: number;
  screenRuntimeMs: number;
  lastPlayedAt: string | null;
  status?: "online" | "offline";
  onSince?: string | null;
  offSince?: string | null;
  sessionHistory?: SessionHistory[];
};

type Result = {
  generatedAt: string;
  source: string;
  totals: {
    verifiedPlays: number;
    exactRuntimeLabel: string;
    screenRuntimeLabel: string;
    exactRuntimeMs: number;
    screenRuntimeMs: number;
  };
  perAd: PerAd[];
  perScreen: PerScreen[];
};

function msToDuration(ms: number): string {
  const mins = Math.floor(Math.max(0, ms) / 60_000);
  const hours = Math.floor(mins / 60);
  const remainder = mins % 60;
  if (hours > 0) return `${hours}h ${remainder}m`;
  if (mins > 0) return `${remainder}m`;
  return `${Math.floor(Math.max(0, ms) / 1000)}s`;
}

function formatMoment(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ProofOfPlayCard({
  endpoint,
  screens,
  title = "Proof-of-Play & Ad Runtime Counter",
}: {
  endpoint: string;
  screens: Array<{ id: string; name: string }>;
  title?: string;
}) {
  const [range, setRange] = useState<Range>("today");
  const [deviceId, setDeviceId] = useState("");
  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedScreens, setExpandedScreens] = useState<Set<string>>(new Set());

  const toggleSessionHistory = (deviceId: string) => {
    setExpandedScreens((prev) => {
      const next = new Set(prev);
      if (next.has(deviceId)) next.delete(deviceId);
      else next.add(deviceId);
      return next;
    });
  };

  const query = useMemo(() => {
    const params = new URLSearchParams({ range });
    if (deviceId) params.set("device_id", deviceId);
    return params.toString();
  }, [range, deviceId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${endpoint}?${query}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `Analytics request failed (${res.status})`);
      }
      setData((await res.json()) as Result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load proof of play");
    } finally {
      setLoading(false);
    }
  }, [endpoint, query]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(interval);
  }, [load]);

  const kpis = [
    {
      label: "Verified Plays",
      value: data ? data.totals.verifiedPlays.toLocaleString() : "—",
      detail: "Exact rendered impressions",
      icon: Play,
      color: "text-emerald-400",
    },
    {
      label: "Exact Ad Runtime",
      value: data?.totals.exactRuntimeLabel ?? "—",
      detail: data ? `${data.totals.exactRuntimeMs.toLocaleString()} ms measured` : "Waiting for data",
      icon: Clock,
      color: "text-blue-400",
    },
    {
      label: "Screen Runtime",
      value: data?.totals.screenRuntimeLabel ?? "—",
      detail: "Cumulative device uptime",
      icon: Monitor,
      color: "text-violet-400",
    },
  ];

  return (
    <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
            <Play className="w-5 h-5 text-emerald-500" />
            <span>{title}</span>
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            Actual rendered milliseconds only — buffering and stalls are excluded.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Analytics range"
            value={range}
            onChange={(event) => setRange(event.target.value as Range)}
            className="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-red-500"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
          <select
            aria-label="Screen filter"
            value={deviceId}
            onChange={(event) => setDeviceId(event.target.value)}
            className="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-red-500 max-w-[190px]"
          >
            <option value="">All screens</option>
            {screens.map((screen) => (
              <option key={screen.id} value={screen.id}>
                {screen.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-700 text-xs font-semibold text-neutral-300 hover:text-white hover:bg-neutral-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <a
            href={`${endpoint}?${query}&format=csv`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
          >
            <Download className="w-3.5 h-3.5" />
            Download Proof-of-Play CSV
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-900 bg-red-950/40 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                  {kpi.label}
                </p>
                <Icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <p className="text-2xl font-black text-white mt-2">{kpi.value}</p>
              <p className="text-[11px] text-neutral-500 mt-1">{kpi.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Per-Ad Play Count &amp; Runtime</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-neutral-500">
                <tr className="border-b border-neutral-800">
                  <th className="px-5 py-3">Creative</th>
                  <th className="px-3 py-3 text-right">Plays</th>
                  <th className="px-3 py-3 text-right">Exact runtime</th>
                </tr>
              </thead>
              <tbody>
                {(data?.perAd ?? []).map((ad) => (
                  <tr key={ad.mediaId} className="border-b border-neutral-900 last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-white truncate max-w-[190px]" title={ad.mediaTitle}>
                        {ad.mediaTitle}
                      </p>
                      <p className="text-[10px] text-neutral-500 uppercase">{ad.mediaType}</p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-white">{ad.playCount}</td>
                    <td className="px-3 py-3 text-right font-mono text-emerald-400">
                      {msToDuration(ad.totalPlayMs)}
                    </td>
                  </tr>
                ))}
                {!loading && (data?.perAd.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={3} className="px-5 py-8 text-center text-neutral-500">
                      No verified plays in this range yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Per-Screen Uptime &amp; Playtime</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-neutral-500">
                <tr className="border-b border-neutral-800">
                  <th className="px-5 py-3">Screen</th>
                  <th className="px-3 py-3 text-right">Plays</th>
                  <th className="px-3 py-3 text-right">Ad playtime</th>
                  <th className="px-3 py-3 text-right">Uptime</th>
                </tr>
              </thead>
              <tbody>
                {(data?.perScreen ?? []).map((screen) => {
                  const expanded = expandedScreens.has(screen.deviceId);
                  const isOnline = screen.status === "online";
                  const since = isOnline ? screen.onSince : screen.offSince;
                  const history = screen.sessionHistory ?? [];
                  return (
                    <Fragment key={screen.deviceId}>
                      <tr className="border-b border-neutral-900">
                        <td className="px-5 py-3">
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              onClick={() => toggleSessionHistory(screen.deviceId)}
                              aria-label={`${expanded ? "Hide" : "Show"} session history for ${screen.deviceName}`}
                              className="mt-0.5 text-neutral-500 hover:text-white"
                            >
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate max-w-[170px]">
                                {screen.deviceName}
                              </p>
                              <p
                                className={`mt-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                  isOnline ? "text-emerald-400" : "text-neutral-500"
                                }`}
                              >
                                {isOnline ? "ON" : "OFF"} since {since ? formatMoment(since) : "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-white">{screen.playCount}</td>
                        <td className="px-3 py-3 text-right font-mono text-emerald-400">
                          {msToDuration(screen.totalPlayMs)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-blue-400">
                          {msToDuration(screen.screenRuntimeMs)}
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="border-b border-neutral-900 bg-neutral-900/40">
                          <td colSpan={4} className="px-5 py-3">
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              ON/OFF Session History
                            </p>
                            {history.length === 0 ? (
                              <p className="text-[11px] text-neutral-500">No sessions recorded in this range.</p>
                            ) : (
                              <ul className="space-y-1.5">
                                {history.map((session, index) => (
                                  <li
                                    key={`${screen.deviceId}-${session.startedAt}-${index}`}
                                    className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                  >
                                    <span className={session.status === "online" ? "text-emerald-300" : "text-neutral-400"}>
                                      {session.status === "online" ? "ON" : "OFF"} · {formatMoment(session.startedAt)}
                                      {session.endedAt ? ` → ${formatMoment(session.endedAt)}` : " → now"}
                                    </span>
                                    <span className="font-mono text-neutral-500">
                                      {msToDuration(session.durationSeconds * 1000)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!loading && (data?.perScreen.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-neutral-500">
                      No screen activity in this range yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {data && (
        <p className="text-[10px] text-neutral-600 text-right">
          Generated {new Date(data.generatedAt).toLocaleString()} · source: {data.source}
        </p>
      )}
    </section>
  );
}
