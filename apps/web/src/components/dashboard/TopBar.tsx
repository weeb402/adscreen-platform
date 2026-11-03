import Link from "next/link";
import { Plus, Download, Wifi } from "lucide-react";

interface TopBarProps {
  orgName: string;
}

export function TopBar({ orgName }: TopBarProps) {
  const displayOrg = (!orgName || orgName.toLowerCase() === "default network") ? "DH Infotech" : orgName;

  return (
    <header className="h-16 bg-white/95 backdrop-blur border-b border-ivory-300 px-6 sm:px-8 flex items-center justify-between sticky top-0 z-20 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider hidden sm:inline">
          Active Network:
        </span>
        <span className="text-sm font-bold text-teal-950 px-3 py-1 rounded-lg bg-ivory-100 border border-ivory-300">
          {displayOrg}
        </span>
        <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
          <Wifi className="w-3 h-3 text-emerald-600" />
          <span className="hidden md:inline">Gateway Live</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <a
          href="/app-debug.apk"
          download="AdScreen-Standee-Player.apk"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-semibold transition"
          title="Download Android APK for Standees & Smart TVs"
        >
          <Download className="w-3.5 h-3.5 text-teal-700" />
          <span className="hidden sm:inline">Standee APK</span>
        </a>

        <Link
          href="/devices/new"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-coral-500 hover:bg-coral-600 text-white text-xs font-semibold shadow-sm transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Pair New Screen</span>
        </Link>
      </div>
    </header>
  );
}
