import type { Metadata } from "next";
import Link from "next/link";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  Maximize,
  Monitor,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  ANDROID_APK_URL,
  ANDROID_MIN_VERSION,
  APP_NAME,
} from "@/lib/constants";
import {
  LATEST_ANDROID_RELEASE,
  formatBytes,
  formatReleaseDate,
} from "@/lib/releases";
import { CopyShaButton } from "./CopyShaButton";
import { ReleaseArchive } from "./ReleaseArchive";
import { TutorialVideoPlayer } from "@/components/TutorialVideoPlayer";

const latest = LATEST_ANDROID_RELEASE;

export const metadata: Metadata = {
  title: `Download Android Player v${latest.version} | ${APP_NAME}`,
  description:
    "Sideload the AdScreen Android player APK. Auto-recovers Wi-Fi after power cuts, re-syncs multi-screen clocks in under 2 seconds, caches media for offline playback, and stays awake in full-screen kiosk mode.",
};

const highlights = [
  {
    icon: Wifi,
    title: "Automatic Wi-Fi recovery",
    body: "On boot and every 15 seconds while offline, the player re-enables Wi-Fi, uses a Device Owner shell fallback, and reconnects saved networks so unattended screens come back online.",
  },
  {
    icon: RefreshCw,
    title: "Sub-2s clock re-sync",
    body: "The moment validated internet returns, every standee fetches an uncached manifest and jumps back to the exact shared positionInLoopMs across all screens.",
  },
  {
    icon: WifiOff,
    title: "Offline media cache",
    body: "Active videos, images, and ticker settings are cached locally so playback and announcements continue without Wi-Fi.",
  },
  {
    icon: Maximize,
    title: "Kiosk full-screen lock",
    body: "The display stays awake in full-screen kiosk mode while ads and the ticker run without interrupting playback.",
  },
];

const setupSteps = [
  {
    icon: ShieldCheck,
    title: "Allow unknown sources",
    body: "On the Android standee, open Settings → Security and allow installs from your browser or file manager (plus AdScreen Player, so in-app updates can install).",
  },
  {
    icon: Download,
    title: "Install the APK",
    body: `Download adscreen-player-latest.apk (v${latest.version}), open it from Downloads, and tap Install.`,
  },
  {
    icon: KeyRound,
    title: "Pair with a 6-character code",
    body: "Open the player, sign in to the client portal, generate a pairing code, and type it on the standee.",
  },
  {
    icon: Play,
    title: "Let it sync and loop",
    body: "The player downloads the assigned media, hides the system bars, and loops the playlist 24/7.",
  },
];

const requirements = [
  "Android 7.0-16 (API 24-36) for v1.4.0",
  "2 GB RAM minimum / 4 GB recommended",
  "16 GB storage minimum / 32 GB+ recommended",
  "Wi-Fi or Ethernet for first sync",
];

const compatibilityRows = [
  {
    build: "v1.4.0-test / v1.4.0 (Recommended)",
    android: "Android 7.0 - Android 16 (API 24-36)",
    minimum: "2 GB RAM / 16 GB Storage / Quad-core ARM",
    recommended: "4 GB RAM / 32 GB+ Storage / Dual-band Wi-Fi or Ethernet",
    note: "Includes bundled SSL roots for Android 7.0/7.1 boards.",
  },
  {
    build: "v1.3.0 - v1.3.5",
    android: "Android 8.0 - Android 15 (API 26-35)",
    minimum: "2 GB+ RAM / 16 GB+ Storage",
    recommended: "Use v1.4.0 for current hardware guidance.",
  },
  {
    build: "v1.2.0 - v1.2.2",
    android: "Android 8.0 - Android 14 (API 26-34)",
    minimum: "Legacy QA builds",
    recommended: "Use for compatibility testing only.",
  },
];

export default function DownloadPage() {
  const hasTutorialVideo = existsSync(
    path.join(process.cwd(), "public", "tutorials", "adscreen-tutorial.mp4")
  );

  return (
    <div className="min-h-screen bg-[#070A12] text-white selection:bg-[#D60002] selection:text-white">
      <header className="border-b border-white/10 bg-[#070A12]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/login" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D60002] shadow-lg shadow-red-900/30">
              <Play className="h-4 w-4 fill-white text-white" />
            </span>
            <span className="font-headline text-lg font-black uppercase tracking-tight text-white">
              AdScreen
            </span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              href="/manual"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white transition hover:border-white/30 hover:bg-white/10"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">User Manual &amp; Video Guide</span>
              <span className="sm:hidden">Manual</span>
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white transition hover:border-white/30 hover:bg-white/10"
            >
              Client Login
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <section className="overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#160507] via-[#0B1020] to-[#0B1020] p-6 sm:p-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#D60002]/30 bg-[#D60002]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-red-200">
            <Smartphone className="h-3.5 w-3.5" />
            Android player · v{latest.version}
          </span>

          <h1 className="mt-5 font-headline text-4xl font-black uppercase leading-[0.95] tracking-tight text-white sm:text-5xl">
            Download the player.
            <br />
            <span className="text-[#ff2d30]">Light up the screen.</span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300">
            Sideload AdScreen directly onto a commercial standee, smart display,
            tablet, or Android TV box. No Play Store account required.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <a
              href={ANDROID_APK_URL}
              download
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D60002] px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-red-900/30 transition hover:-translate-y-0.5 hover:bg-[#b00002]"
            >
              <Download className="h-4 w-4" />
              Download Latest Recommended (v{latest.version})
            </a>
            <Link
              href="/player"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:border-white/30 hover:bg-white/10"
            >
              <Monitor className="h-4 w-4" />
              Launch Browser Player
            </Link>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-[#D60002]/20 bg-[#D60002]/5 p-4">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a5c]" />
            <p className="text-xs leading-relaxed text-slate-300">
              <span className="font-black uppercase tracking-wider text-red-200">
                Best for:
              </span>{" "}
              {latest.bestFor}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              v{latest.version} · code {latest.versionCode}
            </span>
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              {formatBytes(latest.sizeBytes)} APK
            </span>
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              {ANDROID_MIN_VERSION}
            </span>
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Released {formatReleaseDate(latest.releaseDate)}
            </span>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-black/30 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                SHA-256 checksum
              </p>
              <code className="mt-1 block break-all font-mono text-[10px] leading-relaxed text-slate-400">
                {latest.sha256}
              </code>
            </div>
            <CopyShaButton
              sha256={latest.sha256}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[11px] font-bold text-slate-200 transition hover:border-white/30 hover:bg-white/10"
            />
          </div>
        </section>

        <section className="mt-8">
          <h2 className="font-headline text-2xl font-black uppercase tracking-tight text-white">
            New in v{latest.version}
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map((item) => (
              <article
                key={item.title}
                className="rounded-3xl border border-white/10 bg-white/[0.03] p-6"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#D60002]/10 text-[#ff5a5c]">
                  <item.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-headline text-lg font-bold text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {item.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-3xl border border-white/10 bg-gradient-to-br from-[#160507] via-[#0B1020] to-[#0B1020] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline text-2xl font-black uppercase tracking-tight text-white">
              What&apos;s new in v{latest.version}
            </h2>
            <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {latest.buildType}
            </span>
          </div>
          <ul className="mt-5 space-y-3">
            {latest.highlights.map((note) => (
              <li key={note} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                {note}
              </li>
            ))}
          </ul>
        </section>

        <ReleaseArchive />

        <section className="mt-10 rounded-3xl border border-white/10 bg-[#0B1020] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-headline text-2xl font-black uppercase tracking-tight text-white">
                Supported Android Versions &amp; Hardware Specifications
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
                Match each archived APK to the Android version and hardware class installed on your screen.
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Compatibility matrix
            </span>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
            <div className="hidden grid-cols-4 gap-4 border-b border-white/10 bg-black/30 px-4 py-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 md:grid">
              <span>Build</span>
              <span>Android versions</span>
              <span>Minimum hardware</span>
              <span>Recommended hardware / notes</span>
            </div>
            {compatibilityRows.map((row) => (
              <div
                key={row.build}
                className="border-b border-white/10 px-4 py-4 last:border-b-0 md:grid md:grid-cols-4 md:gap-4"
              >
                <div>
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 md:hidden">
                    Build
                  </span>
                  <p className="text-sm font-bold text-white">{row.build}</p>
                </div>
                <div>
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 md:hidden">
                    Android versions
                  </span>
                  <p className="flex items-start gap-2 text-sm leading-relaxed text-slate-300">
                    <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a5c]" />
                    {row.android}
                  </p>
                </div>
                <div>
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 md:hidden">
                    Minimum hardware
                  </span>
                  <p className="flex items-start gap-2 text-sm leading-relaxed text-slate-300">
                    <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a5c]" />
                    {row.minimum}
                  </p>
                </div>
                <div>
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 md:hidden">
                    Recommended hardware / notes
                  </span>
                  <p className="flex items-start gap-2 text-sm leading-relaxed text-slate-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    {row.recommended}
                  </p>
                  {row.note ? (
                    <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-amber-200/80">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {row.note}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#D60002]/20 bg-[#D60002]/5 p-4 sm:flex-row sm:items-start">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D60002]/10 text-[#ff5a5c]">
              <Monitor className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.16em] text-red-200">
                Media &amp; Kiosk Notes
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">
                1080×1920 Portrait / 1920×1080 Landscape MP4 (H.264) &amp; PNG/JPG/WEBP support. Zero Google accounts are required before Device Owner setup.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <TutorialVideoPlayer
            videoSrc={hasTutorialVideo ? "/tutorials/adscreen-tutorial.mp4" : null}
            className="border-white/10 bg-white/[0.03]"
          />
        </section>

        <section className="mt-10 rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-2xl font-black uppercase tracking-tight text-white">
              Standee setup
            </h2>
            <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              ~3 min
            </span>
          </div>

          <ol className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {setupSteps.map((step, index) => (
              <li key={step.title} className="flex gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D60002]/30 bg-[#D60002]/10 text-[#ff5a5c]">
                  <step.icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-sm font-bold text-white">
                    {index + 1}. {step.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-200/80">
            <ZapNote />
            <span>
              The public APK already points at{" "}
              <span className="font-mono text-amber-100">
                https://adscreen-web.vercel.app
              </span>
              . Use{" "}
              <span className="font-semibold text-amber-100">
                Custom Server Settings
              </span>{" "}
              only when AdScreen is deployed on a different domain.
            </span>
          </div>
        </section>

        <section className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-[#0B1020] p-6">
            <h2 className="font-headline text-lg font-bold text-white">
              Requirements
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-slate-400">
              {requirements.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#0B1020] p-6">
            <h2 className="font-headline text-lg font-bold text-white">
              Manage the screen
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Sign in to upload campaigns, pair standees, and check playback
              health. Prefer a browser? The web player works without an install.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D60002] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#b00002]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Client Login
              </Link>
              <Link
                href="/player"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-white transition hover:border-white/30 hover:bg-white/10"
              >
                <Monitor className="h-3.5 w-3.5" />
                Web Player
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-[#05070D]">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="transition hover:text-slate-300">
              Client Login
            </Link>
            <Link href="/player" className="transition hover:text-slate-300">
              Web Player
            </Link>
            <a
              href={ANDROID_APK_URL}
              download
              className="inline-flex items-center gap-1.5 transition hover:text-slate-300"
            >
              <Download className="h-3.5 w-3.5" />
              APK
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ZapNote() {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-amber-300/20 text-[10px] font-black text-amber-300"
    >
      !
    </span>
  );
}
