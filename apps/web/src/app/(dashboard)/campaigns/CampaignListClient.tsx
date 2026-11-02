"use client";

import { useState } from "react";
import Link from "next/link";
import { toggleCampaignStatus, deleteCampaign } from "@/app/campaigns/actions";
import {
  CalendarClock,
  Plus,
  Trash2,
  Play,
  Pause,
  Layers,
  Monitor,
  CheckCircle,
  Eye,
} from "lucide-react";

interface Campaign {
  id: string;
  name: string;
  status: string;
  priority: number;
  starts_at: string;
  ends_at: string | null;
  timezone: string;
  playlists: any;
  campaign_assignments: any[];
}

export function CampaignListClient({ initialCampaigns }: { initialCampaigns: Campaign[] }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(initialCampaigns);

  async function handleToggle(id: string, currentStatus: string) {
    const res = await toggleCampaignStatus(id, currentStatus);
    if (res.success && res.status) {
      setCampaigns((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: res.status! } : c))
      );
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Are you sure you want to delete this campaign?")) return;
    const res = await deleteCampaign(id);
    if (!res.error) {
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Campaigns & Schedules</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Broadcast playlists across screens and groups with timezones, priorities, and schedule windows.
          </p>
        </div>

        <Link
          href="/campaigns/new"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Campaign</span>
        </Link>
      </div>

      {campaigns.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <CalendarClock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-900">No Scheduled Campaigns</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto mb-5">
            Publish campaigns to dispatch playlists to targeted displays with automated date and time boundaries.
          </p>
          <Link
            href="/campaigns/new"
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            Create Your First Campaign
          </Link>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Campaign Name</th>
                <th className="py-3 px-4">Playlist</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Target Audience</th>
                <th className="py-3 px-4">Schedule Window</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaigns.map((c) => {
                const isLive = c.status === "active";
                const targets = c.campaign_assignments?.map(
                  (a) => a.devices?.name || a.device_groups?.name || "Target"
                );

                return (
                  <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">TZ: {c.timezone}</div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">
                      {(Array.isArray(c.playlists) ? c.playlists[0]?.name : c.playlists?.name) || "Unassigned"}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => handleToggle(c.id, c.status)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border transition-all ${
                          isLive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                        }`}
                        title="Click to toggle active/paused"
                      >
                        {isLive ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5 fill-current" />}
                        <span className="capitalize">{c.status}</span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        P{c.priority}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-[11px] text-slate-600">
                        {targets.length > 0 ? targets.join(", ") : "Entire Network"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                      {new Date(c.starts_at).toLocaleDateString()}
                      {c.ends_at ? ` → ${new Date(c.ends_at).toLocaleDateString()}` : " (Indefinite)"}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/campaigns/${c.id}`}
                          className="p-1 text-slate-400 hover:text-slate-800 rounded transition-colors"
                          title="Resolved Manifest Preview"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleDelete(c.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          title="Delete campaign"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
