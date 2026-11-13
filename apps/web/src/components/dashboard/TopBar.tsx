import Link from "next/link";
import { Plus, Download, Monitor, Laptop } from "lucide-react";
import { ANDROID_APK_URL } from "@/lib/constants";

interface TopBarProps {
  orgName: string;
}

export function TopBar({ orgName }: TopBarProps) {
  const displayOrg = orgName && orgName.toLowerCase() !== "default network" ? orgName : "Main Network";

  return (
    <header className="h-16 bg-white border-b border-neutral-200 px-6 sm:px-8 flex items-center justify-between sticky top-0 z-20 font-sans">
      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider hidden sm:inline">
          Network:
        </span>
        <span className="text-xs font-bold text-neutral-900 px-3 py-1 rounded-full bg-neutral-100 border border-neutral-200">
          {displayOrg}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <a
          href="/downloads/AdScreen-Windows-Player.zip"
          download="AdScreen-Windows-Player.zip"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border border-neutral-200 text-xs font-bold transition"
          title="Download Dedicated Windows Standee Player App (.exe)"
        >
          <Laptop className="w-3.5 h-3.5 text-[#D60002]" />
          <span className="hidden sm:inline">Windows App (.exe)</span>
        </a>

        <a
          href={ANDROID_APK_URL}
          download="AdScreen-Standee-Player.apk"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border border-neutral-200 text-xs font-bold transition"
          title="Download Android APK (14.3 MB)"
        >
          <Download className="w-3.5 h-3.5 text-neutral-700" />
          <span className="hidden sm:inline">Android APK</span>
        </a>

        <a
          href="/player"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border border-neutral-200 text-xs font-bold transition"
          title="Open Standee Web Player in browser"
        >
          <Monitor className="w-3.5 h-3.5 text-neutral-700" />
          <span className="hidden md:inline">Web Player</span>
        </a>

        <Link
          href="/client"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold shadow-sm transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Pair Screen</span>
        </Link>
      </div>
    </header>
  );
}
