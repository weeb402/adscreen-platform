import Link from "next/link";
import { APP_NAME } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand/Logo";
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
  Tv,
  Smartphone,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="min-h-screen bg-ivory-100 text-stone-900 flex flex-col justify-between selection:bg-coral-100 selection:text-coral-900">
      {/* Top Navigation Bar */}
      <header className="border-b border-ivory-300 bg-white/95 backdrop-blur sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Logo size="md" />

          <div className="flex items-center gap-3">
            <a
              href="/app-debug.apk"
              download="AdScreen-Standee-Player.apk"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-950 border border-teal-200 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5 text-coral-500" />
              <span>Standee APK</span>
            </a>

            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold shadow-md shadow-coral-500/25 transition"
              >
                Go to Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:text-teal-950 hover:bg-ivory-200 transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="px-4 py-2 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold shadow-md shadow-coral-500/25 transition"
                >
                  Get Started Free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section (Clean, uncluttered, no phase badges) */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-16 text-center space-y-6">
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-teal-950 max-w-4xl mx-auto leading-tight">
          Kisi Bhi Screen Ya Standee Ko{" "}
          <span className="text-coral-500 underline decoration-coral-300 decoration-wavy underline-offset-8">
            Digital Advertising Display
          </span>{" "}
          Banayein
        </h1>

        <p className="text-base sm:text-lg text-stone-600 max-w-2xl mx-auto leading-relaxed">
          Central cloud dashboard se apne retail stores, showrooms, malls ya restaurants ke
          digital standees aur TVs par high-resolution ads, videos aur posters chalayein.
          Internet band hone par bhi ads bina rukawat chalte rahenge!
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-4">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-sm font-bold shadow-xl shadow-coral-500/25 transition-all hover:scale-105"
          >
            Start Free • Create Account
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            href="/devices/new"
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-ivory-50 border border-ivory-300 text-teal-950 text-sm font-bold shadow-sm transition"
          >
            <Monitor className="w-4 h-4 text-coral-500" />
            Pair New Screen
          </Link>

          <a
            href="/app-debug.apk"
            download="AdScreen-Standee-Player.apk"
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-teal-950 hover:bg-teal-900 text-white text-sm font-bold shadow-md transition"
          >
            <Download className="w-4 h-4 text-coral-400" />
            Download Standee APK (15 MB)
          </a>
        </div>

        {/* 3 Key Standout Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-10 max-w-4xl mx-auto text-left">
          <div className="p-4 rounded-xl bg-white border border-ivory-300 shadow-sm flex items-start gap-3">
            <div className="p-2 rounded-lg bg-teal-50 text-teal-900 shrink-0">
              <Smartphone className="w-5 h-5 text-teal-800" />
            </div>
            <div>
              <div className="font-bold text-xs text-teal-950">Portrait 9:16 Standee Ready</div>
              <div className="text-[11px] text-stone-500 mt-0.5">Vertical tall standees aur horizontal landscape TVs dono support karta hai.</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-ivory-300 shadow-sm flex items-start gap-3">
            <div className="p-2 rounded-lg bg-coral-50 text-coral-600 shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-xs text-teal-950">100% Offline-First Caching</div>
              <div className="text-[11px] text-stone-500 mt-0.5">High-res video &amp; image local cache me save hoti hai, net disconnect hone par bhi screen chalegi.</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-ivory-300 shadow-sm flex items-start gap-3">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-xs text-teal-950">Dedicated Kiosk Lockdown</div>
              <div className="text-[11px] text-stone-500 mt-0.5">Device owner locktask mode, offline PIN protection aur emergency recovery code.</div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Modules Grid */}
      <section className="max-w-6xl mx-auto px-6 pb-20 w-full">
        <div className="text-center mb-8">
          <span className="text-xs font-bold uppercase tracking-widest text-stone-400">
            Platform Capabilities
          </span>
          <h2 className="text-2xl font-extrabold text-teal-950 mt-1">
            Complete Digital Signage Suite
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Card 1: Devices */}
          <Link
            href="/devices"
            className="group p-6 rounded-2xl bg-white border border-ivory-300 hover:border-coral-400 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 flex items-center justify-center mb-4">
                <Monitor className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-teal-950 text-base group-hover:text-coral-600 transition">
                Screens &amp; Standees
              </h3>
              <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                6-digit quick pairing code se kisi bhi TV, tablet ya standee ko 30 second me connect karein.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-600 mt-4">
              Manage Displays <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 2: Media */}
          <Link
            href="/media"
            className="group p-6 rounded-2xl bg-white border border-ivory-300 hover:border-coral-400 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="h-11 w-11 rounded-xl bg-coral-50 border border-coral-200 text-coral-600 flex items-center justify-center mb-4">
                <PlayCircle className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-teal-950 text-base group-hover:text-coral-600 transition">
                Ad Creatives Library
              </h3>
              <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                High-definition MP4 videos, 4K WebP/PNG posters aur live web URLs upload karein.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-600 mt-4">
              Upload Media <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 3: Playlists */}
          <Link
            href="/playlists"
            className="group p-6 rounded-2xl bg-white border border-ivory-300 hover:border-coral-400 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 flex items-center justify-center mb-4">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-teal-950 text-base group-hover:text-coral-600 transition">
                Playlists &amp; Timing
              </h3>
              <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                Drag-and-drop se ads ki sequence banayein, slide durations (5-60s) aur smooth fade transitions set karein.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-600 mt-4">
              Create Playlists <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 4: Campaigns */}
          <Link
            href="/campaigns"
            className="group p-6 rounded-2xl bg-white border border-ivory-300 hover:border-coral-400 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="h-11 w-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mb-4">
                <CalendarClock className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-teal-950 text-base group-hover:text-coral-600 transition">
                Scheduled Campaigns
              </h3>
              <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                Date &amp; time based scheduling: Morning vs Evening offers, specific days of week, priority overrides.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-600 mt-4">
              Schedule Campaigns <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 5: Remote Control */}
          <Link
            href="/commands"
            className="group p-6 rounded-2xl bg-white border border-ivory-300 hover:border-coral-400 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 flex items-center justify-center mb-4">
                <Terminal className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-teal-950 text-base group-hover:text-coral-600 transition">
                Remote Control
              </h3>
              <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                Kisi bhi screen ko office se hi restart karein, instant ad sync karein, cache clear karein ya orientation badlein.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-600 mt-4">
              Dispatch Commands <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>

          {/* Card 6: Analytics */}
          <Link
            href="/analytics"
            className="group p-6 rounded-2xl bg-white border border-ivory-300 hover:border-coral-400 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="h-11 w-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-4">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-teal-950 text-base group-hover:text-coral-600 transition">
                Proof-of-Play Reports
              </h3>
              <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                Advertisers ke liye real impression counts, total airtime minutes aur CSV data export proof.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-coral-600 mt-4">
              View Analytics <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
            </span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-ivory-300 bg-white py-8 px-6 text-center text-xs text-stone-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Logo size="sm" />
            <span>— Commercial Digital Signage &amp; Dedicated Kiosk Platform</span>
          </div>
          <div className="text-stone-400">
            Android Player APK • Cloud Dashboard • Multi-Tenant Architecture
          </div>
        </div>
      </footer>
    </main>
  );
}
