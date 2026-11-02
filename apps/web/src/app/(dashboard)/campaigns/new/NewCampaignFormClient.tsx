"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createCampaign } from "@/app/campaigns/actions";
import { ArrowLeft, CalendarClock, Loader2, AlertCircle } from "lucide-react";

interface Option {
  id: string;
  name: string;
}

interface NewCampaignProps {
  playlists: Option[];
  devices: Option[];
  groups: Option[];
}

export function NewCampaignFormClient({ playlists, devices, groups }: NewCampaignProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [playlistId, setPlaylistId] = useState("");
  const [priority, setPriority] = useState(0);
  const [startsAt, setStartsAt] = useState(new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState("");
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [assignType, setAssignType] = useState<"none" | "device" | "group">("none");
  const [targetId, setTargetId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !playlistId) return;

    setError(null);
    setLoading(true);

    const res = await createCampaign({
      name,
      playlistId,
      priority,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
      timezone,
      deviceId: assignType === "device" ? targetId : undefined,
      groupId: assignType === "group" ? targetId : undefined,
    });

    if (res.error) {
      setError(res.error);
      setLoading(false);
    } else {
      router.push("/campaigns");
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-5">
        <Link
          href="/campaigns"
          className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Publish New Campaign</h1>
          <p className="text-xs text-slate-500 font-medium">
            Schedule an advertising loop with priority resolution and target screen assignments.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Campaign Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Summer Promotion 2026"
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Assigned Playlist</label>
            <select
              required
              value={playlistId}
              onChange={(e) => setPlaylistId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="">Choose playlist...</option>
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Priority (Higher number beats lower)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={priority}
              onChange={(e) => setPriority(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Starts At</label>
            <input
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Ends At (Leave empty for indefinite)
            </label>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Timezone (IANA)</label>
          <input
            type="text"
            required
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 font-mono"
          />
        </div>

        {/* Target Assignment */}
        <div className="pt-4 border-t border-slate-100">
          <label className="block text-xs font-bold text-slate-900 mb-2">Display Assignment Target</label>
          <div className="flex gap-4 mb-3">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="assignType"
                checked={assignType === "none"}
                onChange={() => {
                  setAssignType("none");
                  setTargetId("");
                }}
                className="text-slate-900 focus:ring-slate-900"
              />
              <span>Unassigned (Draft / Template)</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="assignType"
                checked={assignType === "device"}
                onChange={() => {
                  setAssignType("device");
                  setTargetId(devices[0]?.id || "");
                }}
                className="text-slate-900 focus:ring-slate-900"
              />
              <span>Specific Screen</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="assignType"
                checked={assignType === "group"}
                onChange={() => {
                  setAssignType("group");
                  setTargetId(groups[0]?.id || "");
                }}
                className="text-slate-900 focus:ring-slate-900"
              />
              <span>Device Group</span>
            </label>
          </div>

          {assignType === "device" && (
            <div>
              <select
                required
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {assignType === "group" && (
            <div>
              <select
                required
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
          <Link
            href="/campaigns"
            className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-1.5"
          >
            {loading && <Loader2 className="w-3 h-3 animate-spin" />}
            <span>Publish Campaign</span>
          </button>
        </div>
      </form>
    </div>
  );
}
