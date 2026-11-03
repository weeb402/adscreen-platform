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
  Download,
  Image as ImageIcon,
  ListVideo,
  PlayCircle,
  Smartphone,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

export default async function DashboardPage() {
  const supabase = await createClient();

  // Fetch real counts from database
  const [devicesRes, campaignsRes, eventsRes, mediaRes] = await Promise.all([
    supabase.from("devices").select("id, status, last_seen_at, kiosk_desired, kiosk_active, name, orientation", { count: "exact" }),
    supabase.from("campaigns").select("id, status", { count: "exact" }),
    supabase.from("playback_logs").select("id", { count: "exact" }),
    supabase.from("media_assets").select("id", { count: "exact" }),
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
  const totalMediaAssets = mediaRes.count || 0;

  // Devices needing attention: offline or kiosk desired but not active
  const attentionDevices = devices.filter(
    (d) => !d.last_seen_at || (d.kiosk_desired && !d.kiosk_active)
  );

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Top Header & Fast Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ivory-300 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full bg-coral-50 border border-coral-200 text-coral-600 text-[10px] font-bold uppercase tracking-wider">
              Control Center
            </span>
            <span className="text-xs text-stone-400">•</span>
            <span className="text-xs text-stone-500 font-medium">Digital Signage &amp; Standee Network</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-teal-950">
            Screen &amp; Ad Management
          </h1>
          <p className="text-xs text-stone-600 font-medium mt-1">
            Yahan se apne standees aur screens par naye ads run karein, status check karein aur remote control karein.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href="/app-debug.apk"
            download="AdScreen-Standee-Player.apk"
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-ivory-50 text-teal-950 border border-ivory-300 text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Download className="w-4 h-4 text-coral-500" />
            <span>Download Standee APK</span>
          </a>

          <Link
            href="/devices/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold rounded-xl shadow-md shadow-coral-500/20 transition-all hover:scale-[1.02]"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add / Pair Screen</span>
          </Link>
        </div>
      </div>

      {/* QUICK LAUNCH GUIDE: How to run ads easily */}
      <div className="bg-gradient-to-r from-teal-950 via-teal-900 to-teal-950 text-white rounded-2xl p-6 sm:p-7 shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-coral-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-coral-500/20 border border-coral-400/30 text-coral-300 text-[11px] font-semibold mb-2.5">
              <Sparkles className="w-3.5 h-3.5 text-coral-400" />
              <span>Easy Ad Setup Guide</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Kisi Bhi Screen Ya Standee Par Ad Kaise Chalayein?
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 mt-1 leading-relaxed">
              Kewal 3 aasan steps me aap high-resolution (4K/1080p) video ya poster images upload karke live broadcast kar sakte hain:
            </p>
          </div>

          <Link
            href="/media"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold shadow-md shadow-coral-500/30 transition self-start lg:self-auto shrink-0"
          >
            <span>Start Now • Upload Ad Media</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* 3 Step Visual Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-teal-800/80 relative z-10">
          <Link
            href="/media"
            className="p-4 rounded-xl bg-teal-900/60 border border-teal-800 hover:border-coral-400/50 hover:bg-teal-900 transition group block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="w-6 h-6 rounded-full bg-coral-500 text-white text-xs font-bold flex items-center justify-center">
                1
              </span>
              <ImageIcon className="w-4 h-4 text-teal-300 group-hover:text-coral-300 transition-colors" />
            </div>
            <div className="text-sm font-bold text-white group-hover:text-coral-200 transition-colors">
              High-Res Ad Upload Karein
            </div>
            <p className="text-[11px] text-stone-300 mt-1 leading-normal">
              Portrait (9:16 vertical standee) ya Landscape (16:9 TV) video (MP4) ya 4K image upload karein.
            </p>
          </Link>

          <Link
            href="/playlists"
            className="p-4 rounded-xl bg-teal-900/60 border border-teal-800 hover:border-coral-400/50 hover:bg-teal-900 transition group block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="w-6 h-6 rounded-full bg-coral-500 text-white text-xs font-bold flex items-center justify-center">
                2
              </span>
              <ListVideo className="w-4 h-4 text-teal-300 group-hover:text-coral-300 transition-colors" />
            </div>
            <div className="text-sm font-bold text-white group-hover:text-coral-200 transition-colors">
              Playlist &amp; Seconds Set Karein
            </div>
            <p className="text-[11px] text-stone-300 mt-1 leading-normal">
              Apne ads ki sequence banayein aur decide karein ki har slide kitne second chalegi (e.g. 10 sec).
            </p>
          </Link>

          <Link
            href="/devices/new"
            className="p-4 rounded-xl bg-teal-900/60 border border-teal-800 hover:border-coral-400/50 hover:bg-teal-900 transition group block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="w-6 h-6 rounded-full bg-coral-500 text-white text-xs font-bold flex items-center justify-center">
                3
              </span>
              <Smartphone className="w-4 h-4 text-teal-300 group-hover:text-coral-300 transition-colors" />
            </div>
            <div className="text-sm font-bold text-white group-hover:text-coral-200 transition-colors">
              Standee / Screen Connect Karein
            </div>
            <p className="text-[11px] text-stone-300 mt-1 leading-normal">
              Standee par player open karke 6-digit code daalein. Ads automatically download hokar loop me chalne lagenge!
            </p>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Devices */}
        <div className="bg-white border border-ivory-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
              Total Screens &amp; Standees
            </span>
            <div className="p-2 bg-teal-50 rounded-xl text-teal-900">
              <Monitor className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-teal-950">{totalDevices}</div>
          <div className="text-xs text-stone-600 mt-1.5 flex items-center gap-1.5 font-medium">
            <span className="text-emerald-700 font-bold">{onlineDevices} Live Online</span>
            <span>•</span>
            <span className="text-stone-400">{offlineDevices} Offline</span>
          </div>
        </div>

        {/* Live Campaigns */}
        <div className="bg-white border border-ivory-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
              Live Ad Campaigns
            </span>
            <div className="p-2 bg-coral-50 rounded-xl text-coral-600">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-teal-950">{activeCampaigns}</div>
          <p className="text-xs text-stone-600 mt-1.5">
            {totalCampaigns} total schedules created
          </p>
        </div>

        {/* Media Library Count */}
        <div className="bg-white border border-ivory-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
              Ad Creatives (Media)
            </span>
            <div className="p-2 bg-amber-50 rounded-xl text-amber-700">
              <ImageIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-teal-950">{totalMediaAssets}</div>
          <p className="text-xs text-stone-600 mt-1.5">
            4K videos, posters, &amp; URLs
          </p>
        </div>

        {/* Playback Events / Proof-of-Play */}
        <div className="bg-white border border-ivory-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
              Proof-of-Play Logs
            </span>
            <div className="p-2 bg-emerald-50 rounded-xl text-emerald-700">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-teal-950">{totalPlaybackEvents}</div>
          <p className="text-xs text-stone-600 mt-1.5">
            Verified ad impressions recorded
          </p>
        </div>
      </div>

      {/* Standee Installation & Attention Dual Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Standee Installation Box */}
        <div className="bg-white border border-ivory-300 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-900 border border-teal-200 text-[10px] font-bold">
                Hardware Setup
              </span>
              <span className="text-xs text-stone-400">•</span>
              <span className="text-xs text-stone-500 font-medium">Digital Standee / TV / Tablet</span>
            </div>
            <h3 className="text-lg font-bold text-teal-950">
              Standee Device Setup Kaise Karein?
            </h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              Ye Android APK kisi bhi Digital Standee, Android TV box, Android tablet, ya commercial display par install ho jati hai:
            </p>

            <div className="mt-4 space-y-2 text-xs text-stone-700">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-coral-500 shrink-0 mt-0.5" />
                <span><strong>Step 1:</strong> APK ko pen drive ya browser se Standee par install karein.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-coral-500 shrink-0 mt-0.5" />
                <span><strong>Step 2:</strong> App open karne par 6-digit pairing code dikhega.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-coral-500 shrink-0 mt-0.5" />
                <span><strong>Step 3:</strong> Web dashboard se &quot;Pair New Screen&quot; par click karke code daal dein!</span>
              </div>
            </div>
          </div>

          <div className="pt-6 mt-4 border-t border-ivory-200 flex flex-wrap items-center gap-3">
            <a
              href="/app-debug.apk"
              download="AdScreen-Standee-Player.apk"
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-950 hover:bg-teal-900 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5 text-coral-400" />
              <span>Download Player APK (15 MB)</span>
            </a>
            <Link
              href="/devices/new"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-900 hover:text-coral-600 transition"
            >
              <span>Pair Screen Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Displays Needing Attention */}
        <div className="bg-white border border-ivory-300 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-teal-950">Displays Status &amp; Attention</h3>
              </div>
              <Link
                href="/devices"
                className="text-xs font-semibold text-coral-600 hover:text-coral-700 flex items-center gap-1"
              >
                <span>View all</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-xs text-stone-500">
              Offline screens ya aisi displays jinhe attention chahiye.
            </p>

            {attentionDevices.length === 0 ? (
              <div className="py-8 text-center">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-2.5">
                  <Wifi className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold text-teal-950">All Displays Live &amp; Healthy</div>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  Sabhi connected standees aur screens active hain aur regular heartbeat bhej rahi hain.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-ivory-200 mt-3">
                {attentionDevices.slice(0, 4).map((device) => (
                  <div key={device.id} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-stone-100 text-stone-400">
                        <WifiOff className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-teal-950">{device.name}</div>
                        <div className="text-[10px] text-stone-500">
                          {device.last_seen_at
                            ? `Last seen: ${new Date(device.last_seen_at).toLocaleTimeString()}`
                            : "Offline / Not connected yet"}
                        </div>
                      </div>
                    </div>
                    <Link
                      href={`/devices/${device.id}`}
                      className="px-2.5 py-1 text-xs font-medium text-teal-950 hover:bg-ivory-100 border border-ivory-300 rounded-lg transition"
                    >
                      Manage
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-ivory-200 text-right">
            <Link
              href="/commands"
              className="text-xs font-semibold text-teal-900 hover:text-coral-600 transition"
            >
              Open Remote Control Center &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
