"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  Cpu,
  Download,
  HardDrive,
  History,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  ANDROID_RELEASES,
  LATEST_ANDROID_RELEASE,
  RELEASE_FILTERS,
  formatBytes,
  formatReleaseDate,
  type AndroidRelease,
  type ReleaseBadge,
  type ReleaseFilterId,
} from "@/lib/releases";
import { CopyShaButton } from "./CopyShaButton";

function badgeClasses(badge: ReleaseBadge): string {
  switch (badge) {
    case "Latest • Recommended":
      return "border-[#D60002]/40 bg-[#D60002]/15 text-red-200";
    case "Stable":
      return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
    default:
      return "border-amber-400/30 bg-amber-400/10 text-amber-200";
  }
}

function ReleaseCard({ release }: { release: AndroidRelease }) {
  const isLatest = release.versionCode === LATEST_ANDROID_RELEASE.versionCode;

  return (
    <article
      id={`release-v${release.version}`}
      className={`overflow-hidden rounded-3xl border bg-[#0B1020] ${
        isLatest
          ? "border-[#D60002]/45 shadow-2xl shadow-red-950/30"
          : "border-white/10"
      }`}
    >
      <div className="border-b border-white/10 bg-gradient-to-br from-white/[0.06] via-transparent to-transparent p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] ${badgeClasses(
              release.badge
            )}`}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            {release.badge}
          </span>
          <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {release.buildType}
          </span>
          {!release.downloadAvailable && (
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
              Superseded by v{LATEST_ANDROID_RELEASE.version}
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-headline text-3xl font-black tracking-tight text-white">
              v{release.version}
            </h3>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-slate-500">
              versionCode {release.versionCode}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <CalendarDays className="h-3.5 w-3.5" />
            Released {formatReleaseDate(release.releaseDate)}
          </span>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#D60002]/20 bg-[#D60002]/5 p-3.5">
          <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a5c]" />
          <p className="text-xs leading-relaxed text-slate-300">
            <span className="font-black uppercase tracking-wider text-red-200">
              Best for:
            </span>{" "}
            {release.bestFor}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 p-6 sm:p-7 lg:grid-cols-2">
        <div>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-slate-300">
            <Sparkles className="h-4 w-4 text-[#ff5a5c]" />
            What&apos;s new
          </h4>
          <ul className="mt-3.5 space-y-2.5">
            {release.highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs leading-relaxed text-slate-400"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D60002]" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-slate-300">
            <ArrowUpRight className="h-4 w-4 text-emerald-400" />
            Why it&apos;s better than the previous version
          </h4>
          <ul className="mt-3.5 space-y-2.5">
            {release.improvementsOverPrevious.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs leading-relaxed text-slate-400"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 bg-black/20 p-6 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" />
                {formatBytes(release.sizeBytes)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                SHA-256 verified
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="max-w-full break-all rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-slate-400">
                {release.sha256}
              </code>
              <CopyShaButton sha256={release.sha256} />
            </div>
            {release.installNote && (
              <p className="max-w-2xl text-[11px] leading-relaxed text-slate-500">
                {release.installNote}
              </p>
            )}
          </div>

          {release.downloadAvailable ? (
            <a
              href={release.downloadUrl}
              download
              className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-5 py-3 text-xs font-bold text-white transition hover:-translate-y-0.5 ${
                isLatest
                  ? "bg-[#D60002] shadow-xl shadow-red-900/30 hover:bg-[#b00002]"
                  : "border border-white/15 bg-white/5 hover:border-white/30 hover:bg-white/10"
              }`}
            >
              <Download className="h-4 w-4" />
              Download v{release.version} APK
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 py-3 text-xs font-bold text-slate-500"
            >
              <History className="h-4 w-4" />
              Superseded by v{LATEST_ANDROID_RELEASE.version}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ReleaseArchive() {
  const [activeFilter, setActiveFilter] = useState<ReleaseFilterId>("all");

  const filteredReleases = useMemo(() => {
    if (activeFilter === "all") return ANDROID_RELEASES;
    return ANDROID_RELEASES.filter((release) =>
      release.filterTags.includes(activeFilter)
    );
  }, [activeFilter]);

  return (
    <section className="mt-10" aria-labelledby="release-archive-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            <Layers className="h-3.5 w-3.5" />
            Multi-version archive
          </span>
          <h2
            id="release-archive-heading"
            className="mt-4 font-headline text-3xl font-black uppercase tracking-tight text-white"
          >
            Choose version by requirement
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
            Every shipped APK is permanently archived with its exact byte size,
            SHA-256 checksum, and hardware recommendation. The top-level latest
            download always points at v{LATEST_ANDROID_RELEASE.version} for OTA.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-[11px] font-bold text-slate-400">
          {ANDROID_RELEASES.length} archived versions
        </span>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter releases">
        {RELEASE_FILTERS.map((filter) => {
          const active = activeFilter === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActiveFilter(filter.id)}
              aria-pressed={active}
              title={filter.hint}
              className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                active
                  ? "border-[#D60002] bg-[#D60002] text-white shadow-lg shadow-red-900/30"
                  : "border-white/15 bg-white/5 text-slate-300 hover:border-white/30 hover:bg-white/10"
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] text-slate-500">
        {activeFilter === "all"
          ? "Showing every archived release, newest first."
          : `Showing ${filteredReleases.length} of ${ANDROID_RELEASES.length} versions matching “${
              RELEASE_FILTERS.find((filter) => filter.id === activeFilter)?.label
            }”.`}
      </p>

      <div className="mt-5 space-y-5">
        {filteredReleases.map((release) => (
          <ReleaseCard key={release.versionCode} release={release} />
        ))}
      </div>

      {filteredReleases.length === 0 && (
        <div className="mt-5 rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-slate-400">
          No archived release matches this filter yet.
        </div>
      )}
    </section>
  );
}
