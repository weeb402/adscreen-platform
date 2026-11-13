import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  Film,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  Play,
  Settings2,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  Wifi,
  Zap,
} from "lucide-react";
import {
  ANDROID_APK_SIZE,
  ANDROID_APK_URL,
  ANDROID_MIN_VERSION,
  APP_NAME,
} from "@/lib/constants";

export const metadata: Metadata = {
  title: `${APP_NAME} — Android Digital Signage & Ad Screen Platform`,
  description:
    "Turn any screen into a commercial ad screen. Upload media, pair Android standees with a 6-character code, and control your entire digital signage network from one cloud dashboard.",
  openGraph: {
    title: `${APP_NAME} — Android Digital Signage & Ad Screen Platform`,
    description:
      "Cloud-managed digital signage for commercial standees, smart displays, and tablets. Download the Android player and go live in minutes.",
    type: "website",
  },
};

const features = [
  {
    icon: Cloud,
    title: "Real-time cloud management",
    body: "Upload, schedule, and update campaigns from anywhere. Every paired screen picks up the change in seconds — no USB drives or site visits.",
  },
  {
    icon: KeyRound,
    title: "6-character instant pairing",
    body: "Generate a code in the dashboard, type it on the player, and the screen is linked. No IP addresses, port forwarding, or network setup.",
  },
  {
    icon: UploadCloud,
    title: "Direct 50 MB media delivery",
    body: "High-resolution MP4 video and print-quality images stream straight to the device. Playlists loop smoothly with no re-encoding.",
  },
  {
    icon: Layers,
    title: "Multi-screen fleet control",
    body: "Group screens by location, monitor playback health, and push updates to an entire network from a single admin console.",
  },
];

const setupSteps = [
  {
    icon: ShieldCheck,
    title: "Allow unknown sources",
    body: "On the Android standee, open Settings → Security → allow installs from your browser or file manager.",
  },
  {
    icon: Download,
    title: "Install the APK",
    body: "Download adscreen-player-latest.apk, open it from your downloads, and tap Install.",
  },
  {
    icon: Settings2,
    title: "Point it at AdScreen",
    body: "Open the player, tap Custom Server Settings, and enter https://adscreen-web.vercel.app.",
  },
  {
    icon: KeyRound,
    title: "Enter your pairing code",
    body: "Sign in to the client portal, generate a 6-character code, and type it on the player.",
  },
];

const workflow = [
  {
    step: "01",
    icon: UploadCloud,
    title: "Upload your media",
    body: "Add MP4 videos, images, or website URLs up to 50 MB each from the dashboard.",
  },
  {
    step: "02",
    icon: KeyRound,
    title: "Pair a screen",
    body: "Generate a 6-character code and enter it on the Android or Windows player.",
  },
  {
    step: "03",
    icon: Play,
    title: "Press play",
    body: "The player downloads the queue and loops it full-screen 24/7 — even after a reboot.",
  },
];

function Navbar() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#070A12]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D60002] shadow-lg shadow-red-900/30">
            <Play className="h-4 w-4 fill-white text-white" />
          </span>
          <span className="font-headline text-lg font-black uppercase tracking-tight text-white">
            AdScreen
          </span>
          <span className="hidden rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 sm:inline">
            Platform
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex">
          <a href="#features" className="transition hover:text-white">
            Features
          </a>
          <a href="#download" className="transition hover:text-white">
            Download App
          </a>
          <a href="#setup" className="transition hover:text-white">
            Setup Guide
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden rounded-full px-3 py-2 text-sm font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white sm:inline-flex"
          >
            Client Login
          </Link>
          <a
            href="#download"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#D60002] px-4 py-2 text-sm font-bold text-white shadow-lg shadow-red-900/30 transition hover:bg-[#b00002]"
          >
            <Download className="h-4 w-4" />
            <span>Download APK</span>
          </a>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-white/10">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-[#D60002]/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 top-40 h-80 w-80 rounded-full bg-indigo-600/10 blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:px-8 lg:pb-28 lg:pt-24">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D60002]/30 bg-[#D60002]/10 px-3 py-1.5 text-xs font-semibold text-red-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Android-first digital signage
            <span className="text-red-300/60">•</span>
            APK available now
          </div>

          <h1 className="mt-6 font-headline text-5xl font-black uppercase leading-[0.9] tracking-tight text-white sm:text-6xl lg:text-7xl">
            Turn any screen into an{" "}
            <span className="text-[#ff2d30]">ad screen.</span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            AdScreen is the cloud platform for commercial standees, smart
            displays, and Android tablets. Upload your campaigns, pair a screen
            with a 6-character code, and control the whole network from one
            dashboard.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={ANDROID_APK_URL}
              download
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D60002] px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-red-900/30 transition hover:-translate-y-0.5 hover:bg-[#b00002]"
            >
              <Download className="h-4 w-4" />
              Download Android APK
            </a>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:border-white/30 hover:bg-white/10"
            >
              Open Client Portal
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
            <span>{ANDROID_MIN_VERSION}</span>
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            <span>{ANDROID_APK_SIZE} download</span>
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            <Link
              href="/player"
              className="inline-flex items-center gap-1 font-semibold text-slate-300 underline-offset-4 transition hover:text-white hover:underline"
            >
              <Monitor className="h-3.5 w-3.5" />
              Try the browser kiosk
            </Link>
          </div>

          <dl className="mt-10 grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["6-char", "Instant pairing"],
              ["50 MB", "Per media file"],
              ["24/7", "Loop playback"],
              ["Multi", "Screen fleet"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="font-headline text-2xl font-black text-white">
                  {value}
                </dt>
                <dd className="mt-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="pointer-events-none absolute -inset-6 rounded-[3rem] bg-[#D60002]/15 blur-3xl" />

          <div className="relative rounded-[2rem] border border-white/10 bg-white/[0.04] p-4 shadow-2xl backdrop-blur sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live standee
              </span>
              <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-[11px] font-bold tracking-[0.2em] text-slate-200">
                A1B2C3
              </span>
            </div>

            <div className="relative mt-4 aspect-[4/5] overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#D60002] via-[#850001] to-[#210406] p-5">
              <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full border border-white/20" />
              <div className="absolute -bottom-12 -left-10 h-40 w-40 rounded-full bg-black/20 blur-2xl" />

              <div className="relative flex h-full flex-col justify-between">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.2em] text-white/70">
                  <span>Campaign 04</span>
                  <span className="inline-flex items-center gap-1">
                    <Wifi className="h-3 w-3" />
                    Synced
                  </span>
                </div>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/70">
                    Now playing
                  </p>
                  <h2 className="mt-2 font-headline text-4xl font-black uppercase leading-none text-white">
                    Summer
                    <br />
                    Collection
                  </h2>
                  <p className="mt-3 max-w-[14rem] text-xs leading-relaxed text-white/75">
                    Full-screen 1080 × 1920 MP4 • 15 seconds • looped
                  </p>
                </div>

                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                    <div className="h-full w-2/3 rounded-full bg-white" />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-white/70">
                    <span>00:12 / 00:15</span>
                    <span>Next: Café promo</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Media queue
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-white">
                  <Film className="h-3.5 w-3.5 text-[#ff2d30]" />
                  12 assets
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Sync status
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Up to date
                </p>
              </div>
            </div>
          </div>

          <div className="absolute -right-4 top-24 hidden items-center gap-2 rounded-2xl border border-white/10 bg-[#111827] px-3 py-2 shadow-xl sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15">
              <Check className="h-4 w-4 text-emerald-300" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Device paired
              </p>
              <p className="text-xs font-bold text-white">Mumbai · Standee 01</p>
            </div>
          </div>

          <div className="absolute -left-5 bottom-28 hidden items-center gap-2 rounded-2xl border border-white/10 bg-[#111827] px-3 py-2 shadow-xl sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D60002]/15">
              <UploadCloud className="h-4 w-4 text-[#ff5a5c]" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                50 MB video
              </p>
              <p className="text-xs font-bold text-white">Delivered in 8s</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const industries = [
    "Retail",
    "Cafés",
    "Gyms",
    "Clinics",
    "Real estate",
    "Events",
  ];

  return (
    <section className="border-b border-white/10 bg-white/[0.02]">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 py-5 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
        <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">
          <Building2 className="h-3.5 w-3.5" />
          Built for commercial spaces
        </span>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-400">
          {industries.map((industry) => (
            <span key={industry}>{industry}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-24 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#ff5a5c]">
            Everything you need
          </p>
          <h2 className="mt-3 font-headline text-4xl font-black uppercase leading-none tracking-tight text-white sm:text-5xl">
            One dashboard. Every screen.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-400">
            A complete Android-first signage stack — from the media library to
            the standee on the shop floor.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <article
              key={feature.title}
              className="group rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-[#D60002]/40 hover:bg-white/[0.05]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#D60002]/10 text-[#ff5a5c] transition group-hover:bg-[#D60002] group-hover:text-white">
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 font-headline text-lg font-bold text-white">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {feature.body}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-6 rounded-3xl border border-white/10 bg-gradient-to-r from-white/[0.05] to-transparent p-6 sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Globe, label: "Web dashboard", note: "Manage anywhere" },
              { icon: Cloud, label: "Secure cloud queue", note: "Encrypted delivery" },
              { icon: Smartphone, label: "Android / Windows player", note: "Full-screen kiosk" },
              { icon: Monitor, label: "Your screen", note: "24/7 playback" },
            ].map((node, index) => (
              <div key={node.label} className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/30 text-slate-200">
                  <node.icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{node.label}</p>
                  <p className="text-xs text-slate-500">{node.note}</p>
                </div>
                {index < 3 && (
                  <ArrowRight className="ml-auto hidden h-4 w-4 shrink-0 text-slate-600 lg:block" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="border-y border-white/10 bg-white/[0.02] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#ff5a5c]">
              How it works
            </p>
            <h2 className="mt-3 font-headline text-4xl font-black uppercase leading-none tracking-tight text-white sm:text-5xl">
              Live in three steps.
            </h2>
          </div>
          <Link
            href="/login"
            className="inline-flex w-fit items-center gap-2 text-sm font-bold text-slate-300 transition hover:text-white"
          >
            Open the dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {workflow.map((item) => (
            <article
              key={item.step}
              className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0B1020] p-6 sm:p-8"
            >
              <span className="absolute right-5 top-4 font-headline text-5xl font-black text-white/[0.06]">
                {item.step}
              </span>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#D60002]/10 text-[#ff5a5c]">
                <item.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 font-headline text-xl font-bold text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function DownloadSection() {
  return (
    <section id="download" className="scroll-mt-24 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#160507] via-[#0B1020] to-[#0B1020]">
          <div className="grid grid-cols-1 gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:p-12">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#D60002]/30 bg-[#D60002]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-red-200">
                <Smartphone className="h-3.5 w-3.5" />
                Android player
              </span>
              <h2 className="mt-5 font-headline text-4xl font-black uppercase leading-[0.95] tracking-tight text-white sm:text-5xl">
                Download the player.
                <br />
                <span className="text-[#ff2d30]">Light up the screen.</span>
              </h2>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
                Sideload AdScreen directly onto a commercial standee, smart
                display, tablet, or Android TV box. No Play Store account
                required.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a
                  href={ANDROID_APK_URL}
                  download
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D60002] px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-red-900/30 transition hover:-translate-y-0.5 hover:bg-[#b00002]"
                >
                  <Download className="h-4 w-4" />
                  Download Android Player (.APK)
                </a>
                <Link
                  href="/player"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:border-white/30 hover:bg-white/10"
                >
                  <Monitor className="h-4 w-4" />
                  Launch Browser Player
                </Link>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ANDROID_MIN_VERSION,
                  "Smart displays",
                  "Tablets",
                  "TV boxes",
                ].map((item) => (
                  <div
                    key={item}
                    className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-center text-[11px] font-semibold text-slate-300"
                  >
                    {item}
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {ANDROID_APK_SIZE} APK
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Direct sideload
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Works offline after sync
                </span>
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-headline text-lg font-bold text-white">
                  4-step standee setup
                </h3>
                <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  ~3 min
                </span>
              </div>

              <ol className="mt-5 space-y-4">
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

              <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-200/80">
                <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>
                  The public APK already defaults to{" "}
                  <span className="font-mono text-amber-100">
                    https://adscreen-web.vercel.app
                  </span>
                  . Use Custom Server Settings only when you deploy AdScreen on
                  a different domain.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SetupGuide() {
  return (
    <section
      id="setup"
      className="scroll-mt-24 border-y border-white/10 bg-white/[0.02] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#ff5a5c]">
            Setup guide
          </p>
          <h2 className="mt-3 font-headline text-4xl font-black uppercase leading-none tracking-tight text-white sm:text-5xl">
            From unboxing to live ads.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-400">
            Everything you need to get a commercial Android standee online and
            paired with your AdScreen account.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <article className="rounded-3xl border border-white/10 bg-[#0B1020] p-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D60002]/10 text-[#ff5a5c]">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-headline text-lg font-bold text-white">
              Before you install
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              {[
                "Android 7.0 or newer",
                "2 GB RAM recommended",
                "200 MB free storage",
                "Stable Wi-Fi or Ethernet",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-3xl border border-white/10 bg-[#0B1020] p-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D60002]/10 text-[#ff5a5c]">
              <Lock className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-headline text-lg font-bold text-white">
              Pairing checklist
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              {[
                "Create or sign in to your client account",
                "Generate a 6-character pairing code",
                "Enter the code on the Android player",
                "Wait for the first media sync to finish",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/client"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#ff5a5c] transition hover:text-white"
            >
              Generate a pairing code
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </article>

          <article className="rounded-3xl border border-white/10 bg-[#0B1020] p-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-300">
              <Monitor className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-headline text-lg font-bold text-white">
              No install? Use the browser.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              The AdScreen web player turns any browser into a full-screen
              kiosk. It is ideal for smart TVs, laptops, and quick demos — no
              APK required.
            </p>
            <Link
              href="/player"
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white transition hover:border-white/30 hover:bg-white/10"
            >
              <Play className="h-3.5 w-3.5" />
              Open Browser Player
            </Link>
          </article>
        </div>

        <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a5c]" />
            <p className="text-xs leading-relaxed text-slate-400">
              <span className="font-bold text-white">Player not connecting?</span>{" "}
              Confirm the server URL in Custom Server Settings, check the device
              clock, and regenerate the pairing code if it has expired.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#ff5a5c] transition hover:text-white"
          >
            Go to client login
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] border border-[#D60002]/30 bg-gradient-to-br from-[#D60002] via-[#a30001] to-[#4a0001] px-6 py-12 sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/20" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-black/20 blur-3xl" />

          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/70">
                Ready when you are
              </p>
              <h2 className="mt-3 font-headline text-4xl font-black uppercase leading-none tracking-tight text-white sm:text-5xl">
                Put your screens to work.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                Download the Android player, pair your first standee, and start
                looping high-resolution ads in minutes.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <a
                href={ANDROID_APK_URL}
                download
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-bold text-[#D60002] shadow-xl transition hover:-translate-y-0.5 hover:bg-red-50"
              >
                <Download className="h-4 w-4" />
                Download APK
              </a>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 bg-black/20 px-6 py-3.5 text-sm font-bold text-white backdrop-blur transition hover:bg-black/30"
              >
                Client Login
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#05070D]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="max-w-xs">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D60002]">
                <Play className="h-4 w-4 fill-white text-white" />
              </span>
              <span className="font-headline text-lg font-black uppercase tracking-tight text-white">
                AdScreen
              </span>
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Android-first digital signage for commercial standees, smart
              displays, and screen networks.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
              Product
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="#features" className="transition hover:text-white">
                  Features
                </a>
              </li>
              <li>
                <a href="#download" className="transition hover:text-white">
                  Download App
                </a>
              </li>
              <li>
                <a href="#setup" className="transition hover:text-white">
                  Setup Guide
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
              <li>
                <Link href="/login" className="transition hover:text-white">
                  Client Login
                </Link>
              </li>
              <li>
                <Link href="/admin" className="transition hover:text-white">
                  Admin Console
                </Link>
              </li>
              <li>
                <Link href="/player" className="transition hover:text-white">
                  Web Player
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
              Download
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
              <li>
                <a
                  href={ANDROID_APK_URL}
                  download
                  className="transition hover:text-white"
                >
                  Android APK
                </a>
              </li>
              <li>
                <Link
                  href="/#download"
                  className="transition hover:text-white"
                >
                  Download Page
                </Link>
              </li>
              <li>
                <a
                  href="mailto:datausingpc@gmail.com"
                  className="transition hover:text-white"
                >
                  datausingpc@gmail.com
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <ImageIcon className="h-3.5 w-3.5" />
              Images
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5" />
              MP4 video
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" />
              Web content
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#070A12] text-white selection:bg-[#D60002] selection:text-white">
      <Navbar />
      <main>
        <Hero />
        <TrustStrip />
        <FeaturesSection />
        <HowItWorks />
        <DownloadSection />
        <SetupGuide />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
