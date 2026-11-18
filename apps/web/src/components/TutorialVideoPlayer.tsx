"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  HardDrive,
  MonitorSmartphone,
  Pause,
  Play,
  RotateCcw,
  UploadCloud,
  Wifi,
  Wrench,
} from "lucide-react";

type Step = {
  id: number;
  title: string;
  subtitle: string;
  narration: string;
  icon: React.ComponentType<{ className?: string }>;
};

const STEPS: Step[] = [
  {
    id: 1,
    title: "Power-On & Wi-Fi",
    subtitle: "Hardware Power-On & Wi-Fi Setup",
    narration:
      "Power on the Android standee, connect it to a stable Wi-Fi network, and keep it plugged in so it can recover automatically after power cuts.",
    icon: Wifi,
  },
  {
    id: 2,
    title: "Install APK",
    subtitle: "Installing / Updating the APK",
    narration:
      "Download the latest AdScreen Player APK from /download, install or update it on the device, and allow required permissions for reliable playback.",
    icon: Download,
  },
  {
    id: 3,
    title: "Pair Screen",
    subtitle: "Pairing With a 6-Character Code",
    narration:
      "In the client portal, click Add Screen to generate a one-time 6-character code, then enter it in the Android app to pair the standee to your account.",
    icon: MonitorSmartphone,
  },
  {
    id: 4,
    title: "Upload & Start Ads",
    subtitle: "Upload Media & Start Playback",
    narration:
      "Upload 1080x1920 posters or videos up to 30 MB each within the 1 GB cloud quota, assign them to selected screens, and click START ADS ON SELECTED SCREENS.",
    icon: UploadCloud,
  },
  {
    id: 5,
    title: "Ticker & Proof",
    subtitle: "Scrolling Ticker & Proof-of-Play CSV",
    narration:
      "Configure the live scrolling ticker bar for selected screens and export Proof-of-Play CSV reports to verify what played, when, and for how long.",
    icon: BarChart3,
  },
  {
    id: 6,
    title: "Troubleshoot",
    subtitle: "Quick Troubleshooting & Print Manual",
    narration:
      "If playback or sync issues occur, check Wi-Fi, storage, pairing status, and app version, then use the printable manual or PDF for step-by-step recovery.",
    icon: Wrench,
  },
];

const STEP_MS = 10_000;
const TOTAL_MS = STEP_MS * STEPS.length;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function formatMs(ms: number) {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function StepMockup({ step, progress }: { step: number; progress: number }) {
  const pulse = Math.sin(progress * Math.PI * 2) * 0.5 + 0.5;
  if (step === 0) {
    return (
      <div className="h-full w-full rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border border-slate-700 p-4 sm:p-6 flex flex-col justify-between">
        <div className="flex items-center justify-between text-slate-300 text-xs">
          <span className="font-semibold">AdScreen Standee</span>
          <span className="inline-flex items-center gap-1 text-emerald-300"><Wifi className="w-4 h-4" /> Wi-Fi Connected</span>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="relative w-40 sm:w-52 aspect-[9/16] rounded-[2rem] border-4 border-slate-600 bg-black/60 shadow-2xl flex flex-col items-center justify-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-red-600/20 border border-red-500/40 flex items-center justify-center">
              <MonitorSmartphone className="w-8 h-8 text-red-400" />
            </div>
            <div className="text-white font-bold text-sm">Power On</div>
            <div className="w-28 h-2 bg-slate-700 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${30 + progress * 70}%` }} />
            </div>
            <div className="text-[11px] text-slate-400">Checking network…</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-[10px] sm:text-xs">
          <div className="rounded-lg bg-slate-950/60 border border-slate-700 px-2 py-2 text-slate-300">HDMI / Power OK</div>
          <div className="rounded-lg bg-slate-950/60 border border-emerald-700/50 px-2 py-2 text-emerald-300">Wi-Fi auto-recovery</div>
          <div className="rounded-lg bg-slate-950/60 border border-slate-700 px-2 py-2 text-slate-300">Ready for pairing</div>
        </div>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="h-full w-full rounded-2xl bg-gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950 border border-neutral-800 p-4 sm:p-6 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="text-white font-semibold text-sm flex items-center gap-2"><Download className="w-4 h-4 text-red-400" /> /download</div>
          <span className="text-[10px] uppercase tracking-widest text-emerald-300 border border-emerald-700/40 bg-emerald-950/40 px-2 py-1 rounded-full">Latest v1.3.5</span>
        </div>
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
            <div className="text-xs text-neutral-400 mb-2">Android Player APK</div>
            <div className="text-white font-bold">adscreen-player-latest.apk</div>
            <div className="mt-4 h-2.5 bg-neutral-800 rounded-full overflow-hidden">
              <div className="h-full bg-red-600 rounded-full" style={{ width: `${20 + progress * 80}%` }} />
            </div>
            <div className="mt-2 text-xs text-neutral-400">Installing update… {Math.round(20 + progress * 80)}%</div>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-300"><CheckCircle2 className="w-4 h-4" /> Android 7.0+ compatible</div>
            <div className="flex items-center gap-2 text-emerald-300"><CheckCircle2 className="w-4 h-4" /> Signed release APK</div>
            <div className="flex items-center gap-2 text-emerald-300"><CheckCircle2 className="w-4 h-4" /> Auto-update checks enabled</div>
            <div className="mt-3 rounded-lg border border-red-700/40 bg-red-950/30 p-3 text-red-200">Allow install from this source, then open AdScreen Player.</div>
          </div>
        </div>
      </div>
    );
  }
  if (step === 2) {
    const code = "A1B2C3";
    const shown = Math.max(0, Math.min(6, Math.floor(progress * 7)));
    return (
      <div className="h-full w-full rounded-2xl bg-gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950 border border-neutral-800 p-4 sm:p-6 flex flex-col items-center justify-center">
        <div className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Pair Standee Screen</div>
        <div className="text-white font-headline font-black text-xl sm:text-2xl mb-6 text-center">Enter 6-character pairing code</div>
        <div className="flex gap-2 sm:gap-3 mb-6">
          {code.split("").map((ch, i) => (
            <div key={i} className={`w-10 h-12 sm:w-12 sm:h-14 rounded-xl border flex items-center justify-center font-mono text-xl sm:text-2xl font-bold ${i < shown ? "border-red-500 bg-red-950/40 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-600"}`}>
              {i < shown ? ch : "•"}
            </div>
          ))}
        </div>
        <div className="w-full max-w-sm rounded-xl border border-neutral-800 bg-neutral-950 p-4">
          <div className="flex items-center justify-between text-xs text-neutral-400 mb-2"><span>Client Portal</span><span>One-time code • 10 min</span></div>
          <button type="button" className="w-full rounded-full bg-red-600 text-white text-sm font-bold py-2.5 shadow-lg" style={{ transform: `scale(${1 + pulse * 0.03})` }}>Pair Screen</button>
        </div>
      </div>
    );
  }
  if (step === 3) {
    const usedPct = 18 + progress * 22;
    return (
      <div className="h-full w-full rounded-2xl bg-gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950 border border-neutral-800 p-4 sm:p-6 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="text-white font-semibold text-sm flex items-center gap-2"><UploadCloud className="w-4 h-4 text-red-400" /> 2. Upload &amp; Manage Ads</div>
          <span className="text-[10px] text-neutral-400">1080x1920 • 30 MB max</span>
        </div>
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-3 mb-3">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-neutral-300 flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5 text-red-400" /> Storage Used: {usedPct.toFixed(1)} MB / 1,024 MB</span>
            <span className="text-neutral-400">1 GB cloud quota</span>
          </div>
          <div className="h-2 bg-neutral-800 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${(usedPct / 1024) * 100}%` }} /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
          <div className="rounded-xl border border-dashed border-neutral-700 bg-neutral-950/70 p-4 flex flex-col items-center justify-center text-center">
            <UploadCloud className="w-8 h-8 text-red-400 mb-2" />
            <div className="text-white text-sm font-semibold">Drop poster or MP4</div>
            <div className="text-xs text-neutral-400 mt-1">Compressed 1080p MP4 recommended</div>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4 flex flex-col justify-between">
            <div className="space-y-2 text-xs text-neutral-300">
              <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> 2 screens selected</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> 3 ads ready in loop</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> 500 MB auto-cleaning device cache</div>
            </div>
            <button type="button" className="mt-4 rounded-full bg-red-600 text-white text-xs font-black uppercase tracking-wider py-2.5 px-4" style={{ boxShadow: `0 0 0 ${4 + pulse * 6}px rgba(220,38,38,0.15)` }}>
              START ADS ON SELECTED SCREENS
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (step === 4) {
    return (
      <div className="h-full w-full rounded-2xl bg-gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950 border border-neutral-800 p-4 sm:p-6 flex flex-col gap-3">
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-3">
          <div className="text-xs text-neutral-400 mb-2">Live Scrolling Ticker Bar</div>
          <div className="overflow-hidden rounded-lg bg-red-700/90 border border-red-500/40 py-2">
            <div className="whitespace-nowrap text-white text-sm font-bold" style={{ transform: `translateX(${40 - progress * 80}%)` }}>
              Grand Opening Today • Flat 20% Off • Visit Counter 3 • New Arrivals Every Friday
            </div>
          </div>
        </div>
        <div className="flex-1 rounded-xl border border-neutral-800 bg-neutral-950 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-white font-semibold text-sm flex items-center gap-2"><BarChart3 className="w-4 h-4 text-red-400" /> Proof-of-Play Reports</div>
            <span className="text-[10px] text-emerald-300 border border-emerald-700/40 bg-emerald-950/30 px-2 py-1 rounded-full">CSV Export</span>
          </div>
          <div className="space-y-2 text-xs">
            {[
              ["Lobby Screen", "Summer Promo.mp4", "42 plays", "21m 00s"],
              ["Entrance Screen", "Welcome Poster.jpg", "38 plays", "12m 40s"],
              ["Counter Screen", "Menu Loop.mp4", "35 plays", "17m 30s"],
            ].map((row, i) => (
              <div key={i} className="grid grid-cols-4 gap-2 rounded-lg border border-neutral-800 bg-neutral-900/50 px-2 py-2 text-neutral-300">
                <span className="truncate text-white">{row[0]}</span><span className="truncate">{row[1]}</span><span>{row[2]}</span><span>{row[3]}</span>
              </div>
            ))}
          </div>
          <button type="button" className="mt-4 inline-flex items-center gap-2 rounded-full bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-4 py-2 text-xs font-semibold text-white">
            <BarChart3 className="w-4 h-4" /> Export Proof-of-Play CSV
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="h-full w-full rounded-2xl bg-gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950 border border-neutral-800 p-4 sm:p-6 flex flex-col">
      <div className="text-white font-semibold text-sm flex items-center gap-2 mb-3"><Wrench className="w-4 h-4 text-red-400" /> Quick Troubleshooting</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs flex-1">
        {[
          "Screen offline: check Wi-Fi, power, and app is open",
          "Pairing failed: generate a fresh 6-character code",
          "Upload blocked: keep files ≤ 30 MB and within 1 GB quota",
          "Black screen: verify ads are assigned and START ADS clicked",
          "Cache full: player auto-cleans to 500 MB (LRU)",
          "Need help: print/save the manual or download PDF",
        ].map((t, i) => (
          <div key={i} className="rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-neutral-300 flex items-start gap-2">
            <CheckCircle2 className={`w-4 h-4 mt-0.5 ${i <= Math.floor(progress * 6) ? "text-emerald-400" : "text-neutral-600"}`} />
            <span>{t}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-neutral-400"><BookOpen className="w-4 h-4" /> Use Print / Save Manual as PDF for a field-ready copy.</div>
    </div>
  );
}

export function TutorialVideoPlayer({
  videoSrc,
  className = "",
}: {
  videoSrc?: string | null;
  className?: string;
}) {
  const nativeAvailable = Boolean(videoSrc);
  const [mode, setMode] = useState<"native" | "animated">(nativeAvailable ? "native" : "animated");
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  useEffect(() => {
    setMode(nativeAvailable ? "native" : "animated");
  }, [nativeAvailable]);

  useEffect(() => {
    if (mode !== "animated" || !playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastTsRef.current = null;
      return;
    }
    const tick = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const delta = ts - lastTsRef.current;
      lastTsRef.current = ts;
      setElapsed((prev) => {
        const next = prev + delta;
        if (next >= TOTAL_MS) {
          setPlaying(false);
          return TOTAL_MS;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastTsRef.current = null;
    };
  }, [mode, playing]);

  const stepIndex = Math.min(STEPS.length - 1, Math.floor(elapsed / STEP_MS));
  const stepProgress = (elapsed % STEP_MS) / STEP_MS;
  const currentStep = STEPS[stepIndex];

  const seekAnimated = (nextMs: number) => {
    setElapsed(clamp(nextMs, 0, TOTAL_MS));
  };

  const togglePlay = () => {
    if (elapsed >= TOTAL_MS) setElapsed(0);
    setPlaying((p) => !p);
  };

  const seekNativeToStep = (index: number) => {
    const video = videoRef.current;
    if (!video) return;
    // 45s native walkthrough = 7.5s per step
    video.currentTime = index * 7.5;
    void video.play().catch(() => undefined);
  };

  const chapters = useMemo(() => STEPS, []);

  return (
    <div className={`rounded-3xl border border-neutral-800 bg-neutral-900/80 overflow-hidden ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 sm:px-6 py-4 border-b border-neutral-800 bg-neutral-950/60">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-red-400 font-bold">Tutorial</p>
          <h3 className="text-white font-headline font-black text-lg sm:text-xl">User Manual &amp; Video Guide</h3>
          <p className="text-xs text-neutral-400 mt-0.5">6-step setup walkthrough with native video and instant animated fallback.</p>
        </div>
        <div className="inline-flex rounded-xl border border-neutral-800 bg-neutral-950 p-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setMode("native")}
            disabled={!nativeAvailable}
            className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-bold transition ${mode === "native" ? "bg-red-600 text-white" : "text-neutral-300 hover:text-white"} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            Video
          </button>
          <button
            type="button"
            onClick={() => setMode("animated")}
            className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-bold transition ${mode === "animated" ? "bg-red-600 text-white" : "text-neutral-300 hover:text-white"}`}
          >
            Animated Guide
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {mode === "native" && nativeAvailable ? (
          <div>
            <div className="aspect-video w-full overflow-hidden rounded-2xl border border-neutral-800 bg-black">
              <video
                ref={videoRef}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full"
                src={videoSrc || undefined}
              />
            </div>
            <div className="mt-4">
              <p className="text-xs text-neutral-400 mb-2">Jump to a step:</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {chapters.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => seekNativeToStep(i)}
                    className="rounded-xl border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 px-3 py-2 text-left transition"
                  >
                    <div className="text-[10px] text-red-400 font-bold uppercase tracking-wider">Step {s.id}</div>
                    <div className="text-xs text-white font-semibold leading-tight mt-0.5">{s.title}</div>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-neutral-500">If video playback is unavailable, switch to the instant animated guide.</p>
            </div>
          </div>
        ) : (
          <div>
            <div className="aspect-video w-full rounded-2xl border border-neutral-800 bg-black/40 p-2 sm:p-3">
              <StepMockup step={stepIndex} progress={stepProgress} />
            </div>

            <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-950/70 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-red-600 hover:bg-red-700 text-white transition"
                    aria-label={playing ? "Pause animated guide" : "Play animated guide"}
                  >
                    {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setElapsed(0); setPlaying(true); }}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 transition"
                    aria-label="Restart animated guide"
                    title="Restart"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <div>
                    <div className="text-white font-bold text-sm">Step {stepIndex + 1} of 6: {currentStep.subtitle}</div>
                    <div className="text-xs text-neutral-400">{formatMs(elapsed)} / {formatMs(TOTAL_MS)} · 60-second animated walkthrough</div>
                  </div>
                </div>
                <div className="text-xs text-neutral-400 font-mono">{Math.round((elapsed / TOTAL_MS) * 100)}%</div>
              </div>

              <input
                type="range"
                min={0}
                max={TOTAL_MS}
                step={100}
                value={elapsed}
                onChange={(e) => seekAnimated(Number(e.target.value))}
                className="mt-3 w-full accent-red-600"
                aria-label="Scrub animated guide"
              />

              <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
                {STEPS.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { seekAnimated(i * STEP_MS); setPlaying(true); }}
                    className={`rounded-lg border px-2 py-2 text-left transition ${i === stepIndex ? "border-red-500/70 bg-red-950/30" : "border-neutral-800 bg-neutral-900 hover:bg-neutral-800"}`}
                  >
                    <div className={`text-[10px] font-bold ${i === stepIndex ? "text-red-300" : "text-neutral-500"}`}>Step {s.id}</div>
                    <div className="text-[11px] text-neutral-200 leading-tight">{s.title}</div>
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-neutral-800 bg-black/30 p-3">
                <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-1">Subtitle narration</p>
                <p className="text-sm text-neutral-200 leading-relaxed">{currentStep.narration}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
