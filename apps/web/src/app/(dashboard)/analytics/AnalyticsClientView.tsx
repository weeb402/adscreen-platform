"use client";

import { useState } from "react";
import {
  BarChart3,
  Download,
  PlayCircle,
  Clock,
  Monitor,
  CheckCircle2,
  Film,
  Calendar,
  Layers,
  ArrowUpRight,
} from "lucide-react";
import { exportPlaybackCsv } from "@/app/analytics/actions";

interface AnalyticsProps {
  initialData: {
    total_plays: number;
    total_duration_hours: number;
    active_screens_count: number;
    recent_logs: any[];
    top_media: any[];
    daily_breakdown: any[];
  } | null;
}

export default function AnalyticsClientView({ initialData }: AnalyticsProps) {
  const [data] = useState(initialData);
  const [isExporting, setIsExporting] = useState(false);

  const handleExportCsv = async () => {
    setIsExporting(true);
    const res = await exportPlaybackCsv();
    setIsExporting(false);

    if (res.success && res.csv) {
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `adscreen_proof_of_play_${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  if (!data) {
    return (
      <div className="text-center py-20 bg-white rounded-xl border border-slate-200">
        <p className="text-sm text-slate-500">Failed to load analytics data.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Proof-of-Play & Analytics</h1>
          <p className="text-sm text-slate-500">
            Realtime metrics, verified media impressions, screen uptime, and compliance reporting.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          disabled={isExporting || data.total_plays === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 transition"
        >
          <Download className="h-4 w-4" />
          {isExporting ? "Exporting CSV..." : "Export Proof-of-Play (CSV)"}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-indigo-50 text-indigo-600">
              <PlayCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Verified Impressions</p>
              <p className="text-3xl font-extrabold text-slate-900 mt-0.5">{data.total_plays}</p>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-emerald-50 text-emerald-600">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Airtime</p>
              <p className="text-3xl font-extrabold text-slate-900 mt-0.5">{data.total_duration_hours} hrs</p>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-blue-50 text-blue-600">
              <Monitor className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Active Displays</p>
              <p className="text-3xl font-extrabold text-slate-900 mt-0.5">{data.active_screens_count}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Content Leaderboard & Activity Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Content Leaderboard */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Film className="h-4 w-4 text-indigo-600" />
            Top Broadcast Media
          </h2>

          {data.top_media.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No playback data recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {data.top_media.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-slate-400 w-4">#{idx + 1}</span>
                    <div>
                      <p className="font-semibold text-slate-900 truncate max-w-[150px]">{item.title}</p>
                      <p className="text-[10px] text-slate-400 uppercase font-medium">{item.type}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-indigo-600">{item.plays} plays</span>
                    <p className="text-[10px] text-slate-400">
                      {Math.round(item.duration_ms / 1000)}s total
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Daily Breakdown */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-indigo-600" />
            Daily Airtime Trends
          </h2>

          {data.daily_breakdown.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No trend data available for this range.</p>
          ) : (
            <div className="space-y-3">
              {data.daily_breakdown.map((b) => (
                <div key={b.day} className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">{b.day}</span>
                    <span>
                      <strong>{b.plays}</strong> plays ({b.hours} hrs)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{
                        width: `${Math.min(100, Math.max(5, (b.plays / Math.max(1, data.total_plays)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Proof-of-Play Audit Logs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Recent Proof-of-Play Audit Trail
        </h2>

        {data.recent_logs.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            No playback events received yet. Once Android screens start playing content, telemetry will appear here in realtime.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-2.5">Display Screen</th>
                  <th className="px-4 py-2.5">Media Title</th>
                  <th className="px-4 py-2.5">Campaign</th>
                  <th className="px-4 py-2.5">Duration</th>
                  <th className="px-4 py-2.5">Completed</th>
                  <th className="px-4 py-2.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {(log.devices as any)?.name || "Unknown Screen"}
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">
                      {(log.media_assets as any)?.title || "Unknown Asset"}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {(log.campaigns as any)?.name || "Direct / Fallback"}
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-mono">
                      {Math.round((log.duration_ms || 0) / 1000)}s
                    </td>
                    <td className="px-4 py-3">
                      {log.completed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                          <CheckCircle2 className="h-3 w-3" /> Yes
                        </span>
                      ) : (
                        <span className="text-slate-400">Interrupted</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400">
                      {new Date(log.started_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
