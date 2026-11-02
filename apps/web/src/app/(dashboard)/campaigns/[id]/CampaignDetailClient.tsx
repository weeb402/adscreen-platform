"use client";

import { useState } from "react";
import Link from "next/link";
import { getResolvedManifestPreview } from "@/app/campaigns/actions";
import { ArrowLeft, Monitor, Eye, Loader2, Code2, AlertCircle } from "lucide-react";

interface DeviceOption {
  id: string;
  name: string;
  status: string;
}

interface CampaignDetailProps {
  campaign: {
    id: string;
    name: string;
    status: string;
    priority: number;
    starts_at: string;
    ends_at: string | null;
    timezone: string;
    playlists: any;
  };
  devices: DeviceOption[];
}

export function CampaignDetailClient({ campaign, devices }: CampaignDetailProps) {
  const [selectedDeviceId, setSelectedDeviceId] = useState(devices[0]?.id || "");
  const [previewJson, setPreviewJson] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFetchPreview() {
    if (!selectedDeviceId) return;

    setError(null);
    setLoading(true);

    const res = await getResolvedManifestPreview(selectedDeviceId);

    if (res.error) {
      setError(res.error);
      setPreviewJson(null);
    } else {
      setPreviewJson(res.data);
    }
    setLoading(false);
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-200 pb-5">
        <Link
          href="/campaigns"
          className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{campaign.name}</h1>
          <p className="text-xs text-slate-500 font-medium">
            Playlist: {(Array.isArray(campaign.playlists) ? campaign.playlists[0]?.name : campaign.playlists?.name) || "None"} • Priority: P{campaign.priority} • Status: {campaign.status}
          </p>
        </div>
      </div>

      {/* Manifest Resolver Preview Tool */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-600" />
              <span>Live Resolved Manifest Preview</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Simulates the exact PostgreSQL resolver function (<code>resolve_device_manifest</code>) executed by Android devices during sync.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-end gap-3">
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Select Target Screen to Simulate
            </label>
            {devices.length === 0 ? (
              <p className="text-xs text-slate-400">No paired devices in network.</p>
            ) : (
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.status})
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={handleFetchPreview}
            disabled={loading || !selectedDeviceId}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-2 shrink-0"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <Code2 className="w-3.5 h-3.5" />
            <span>Resolve Manifest</span>
          </button>
        </div>

        {previewJson != null && (
          <div className="space-y-2 pt-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Database Resolver Output (JSON)</span>
              <span className="font-mono text-[11px] text-emerald-600 font-bold">200 OK</span>
            </div>
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-96 leading-relaxed">
              {JSON.stringify(previewJson, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
