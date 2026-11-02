import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  Monitor,
  Wifi,
  WifiOff,
  CalendarClock,
  Activity,
  Plus,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";

export default async function DashboardPage() {
  const supabase = await createClient();

  // Fetch real counts from database
  const [devicesRes, campaignsRes, eventsRes] = await Promise.all([
    supabase.from("devices").select("id, status, last_seen_at, kiosk_desired, kiosk_active, name", { count: "exact" }),
    supabase.from("campaigns").select("id, status", { count: "exact" }),
    supabase.from("playback_logs").select("id", { count: "exact" }),
  ]);

  const devices = devicesRes.data || [];
  const totalDevices = devices.length;

  // Determine online devices (seen within past 15 minutes)
  const now = Date.now();
  const onlineThresholdMs = 15 * 60 * 1000;
  const onlineDevices = devices.filter(
    (d) => d.last_seen_at && now - new Date(d.last_seen_at).getTime() < onlineThresholdMs
  ).length;
  const offlineDevices = totalDevices - onlineDevices;

  const totalCampaigns = campaignsRes.data?.length || 0;
  const activeCampaigns = campaignsRes.data?.filter((c) => c.status === "active").length || 0;
  const totalPlaybackEvents = eventsRes.count || 0;

  // Devices needing attention: offline or kiosk desired but not active
  const attentionDevices = devices.filter(
    (d) => !d.last_seen_at || (d.kiosk_desired && !d.kiosk_active)
  );

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Network Overview</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Real-time status of connected signage hardware, active campaigns, and playback telemetry.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/devices/new"
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Pair New Device</span>
          </Link>
          <Link
            href="/media"
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            <span>Media Library</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Devices */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Displays
            </span>
            <div className="p-2 bg-slate-100 rounded-lg text-slate-700">
              <Monitor className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{totalDevices}</div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 font-medium">
            <span className="text-emerald-600 font-semibold">{onlineDevices} online</span>
            <span>•</span>
            <span className="text-slate-400">{offlineDevices} offline</span>
          </div>
        </div>

        {/* Online / Active Screens */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Online Status
            </span>
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
              <Wifi className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{onlineDevices}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Transmitting regular heartbeats within 15m threshold
          </p>
        </div>

        {/* Active Campaigns */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Campaigns
            </span>
            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{activeCampaigns}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            {totalCampaigns} total scheduled schedules
          </p>
        </div>

        {/* Playback Events */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Playback Events
            </span>
            <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{totalPlaybackEvents}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Verified logged item completions
          </p>
        </div>
      </div>

      {/* Attention Required Section */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-amber-50 text-amber-600 border border-amber-200">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Displays Needing Attention</h2>
              <p className="text-xs text-slate-500">
                Screens currently offline or where kiosk enforcement diverges from admin policy.
              </p>
            </div>
          </div>
          <Link
            href="/devices"
            className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1 transition-colors"
          >
            <span>View all displays</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {attentionDevices.length === 0 ? (
          <div className="p-8 text-center">
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
              <Wifi className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-semibold text-slate-800">All Displays Healthy</h3>
            <p className="text-xs text-slate-400 mt-0.5 max-w-sm mx-auto">
              No hardware anomalies detected. All enrolled players are reporting consistent heartbeats and state.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {attentionDevices.slice(0, 5).map((device) => (
              <div key={device.id} className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-slate-100 text-slate-500">
                    <WifiOff className="w-4 h-4 text-slate-400" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{device.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {device.last_seen_at
                        ? `Last seen: ${new Date(device.last_seen_at).toLocaleTimeString()}`
                        : "Never connected"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {device.kiosk_desired && !device.kiosk_active && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                      Kiosk Divergent
                    </span>
                  )}
                  <Link
                    href={`/devices/${device.id}`}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 rounded-md transition-colors"
                  >
                    Diagnose
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Access Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">1. Hardware</h3>
          <p className="text-xs text-slate-600 mb-4">
            Provision Android tablets, TV boxes, or commercial signage displays with single-use pairing codes.
          </p>
          <Link
            href="/devices/new"
            className="text-xs font-semibold text-slate-900 hover:underline flex items-center gap-1"
          >
            <span>Enroll player</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">2. Content</h3>
          <p className="text-xs text-slate-600 mb-4">
            Upload MP4 videos, images, or validated website URLs. Build sequence playlists with custom durations.
          </p>
          <Link
            href="/playlists"
            className="text-xs font-semibold text-slate-900 hover:underline flex items-center gap-1"
          >
            <span>Organize playlists</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">3. Scheduling</h3>
          <p className="text-xs text-slate-600 mb-4">
            Publish time-bounded campaigns assigned to individual devices or groups with priority conflict rules.
          </p>
          <Link
            href="/campaigns"
            className="text-xs font-semibold text-slate-900 hover:underline flex items-center gap-1"
          >
            <span>Configure campaigns</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}
