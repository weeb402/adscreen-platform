import Link from "next/link";
import { APP_NAME } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import {
  Monitor,
  ShieldCheck,
  HardDrive,
  Wifi,
  PlayCircle,
  Layers,
  CalendarClock,
  Terminal,
  BarChart3,
  Download,
  ArrowRight,
  Sparkles,
  Lock,
  CheckCircle2,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-lg shadow-indigo-500/20">
              AS
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-white">{APP_NAME}</span>
              <span className="hidden sm:inline-block text-[11px] text-slate-400 ml-2 py-0.5 px-2 rounded-full bg-slate-800 border border-slate-700/60 font-medium">
                Production Ready (All Phases)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition"
              >
                Go to Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/80 transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-16 text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>All 9 Phases Complete • Android Player & Cloud Management Ready</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-tight">
          Enterprise Digital Signage &{" "}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-sky-300 to-emerald-400">
            Dedicated Kiosk Management
          </span>
        </h1>

        <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
          Central web dashboard + native Android player turning physical screens into resilient,
          unbreakable commercial advertising displays with offline-first caching, truthful kiosk reporting, and real-time remote telemetry.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-xl shadow-indigo-600/25 transition"
          >
            Launch Web Dashboard
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            href="/devices/new"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-semibold transition"
          >
            <Monitor className="w-4 h-4 text-indigo-400" />
            Pair Display Screen
          </Link>

          <a
            href="/app-debug.apk"
            download="app-debug.apk"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-sm font-semibold transition"
          >
            <Download className="w-4 h-4" />
            Download Android APK (15 MB)
          </a>
        </div>
      </section>

      {/* Feature Modules Grid */}
      <section className="max-w-6xl mx-auto px-6 pb-20 w-full">
        <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-6 text-center">
          Commercial Platform Modules
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Devices */}
          <Link
            href="/devices"
            className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900 transition flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4">
                <Monitor className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base group-hover:text-indigo-300 transition">
                Screens & Displays
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                6-character pairing codes, truthful DeviceOwner LockTask reporting, PIN lockout & emergency recovery codes.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 mt-4">
              Manage Displays <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 2: Media */}
          <Link
            href="/media"
            className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900 transition flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
                <PlayCircle className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base group-hover:text-emerald-300 transition">
                Media Library
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Direct-to-storage signed uploads, magic byte validation, 50MB protection, safe website URLs & Instagram embeds.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 mt-4">
              Browse Assets <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 3: Playlists */}
          <Link
            href="/playlists"
            className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900 transition flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center mb-4">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base group-hover:text-sky-300 transition">
                Playlists & Sequencing
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Drag-and-drop sequencing (`dnd-kit`), per-item durations, fit mode (contain/cover), and seamless cut/fade transitions.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 mt-4">
              Build Playlists <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 4: Campaigns */}
          <Link
            href="/campaigns"
            className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900 transition flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center mb-4">
                <CalendarClock className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base group-hover:text-purple-300 transition">
                Campaign Scheduling
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Date-time windows, timezone alignment, priority overrides (P1-P100), and live resolver simulation tool.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-400 mt-4">
              View Schedules <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 5: Commands */}
          <Link
            href="/commands"
            className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900 transition flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-4">
                <Terminal className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base group-hover:text-amber-300 transition">
                Command Center
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Remote dispatch for sync, pause/resume, clear cache, kiosk lock/unlock, and real-time execution audit logs.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 mt-4">
              Command Center <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 6: Analytics */}
          <Link
            href="/analytics"
            className="group p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900 transition flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mb-4">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base group-hover:text-rose-300 transition">
                Proof-of-Play & Reports
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Verified impression counts, airtime duration logs, top broadcast rankings, and one-click CSV export.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 mt-4">
              View Analytics <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-900/40 py-6 text-center text-xs text-slate-500">
        <p>{APP_NAME} • Android-First MVP • Strict RLS & Offline-First Playback Architecture</p>
      </footer>
    </main>
  );
}
