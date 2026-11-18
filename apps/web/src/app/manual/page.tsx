import type { Metadata } from "next";
import Link from "next/link";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  ArrowRight,
  BookOpen,
  Download,
  FileDown,
  Monitor,
  Wifi,
} from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { ManualPrintButton } from "@/components/manual/ManualPrintButton";
import { TutorialVideoPlayer } from "@/components/TutorialVideoPlayer";

export const metadata: Metadata = {
  title: `User Manual & Video Guide | ${APP_NAME}`,
  description:
    "AdScreen setup manual: hardware and Wi-Fi, APK install/update, 6-character pairing, uploads, ticker, proof-of-play CSV, and troubleshooting with print-to-PDF support.",
};

const troubleshootingRows = [
  {
    issue: "Standee is offline or not syncing",
    checks: "Confirm power, Wi-Fi signal, router internet access, and that the AdScreen Player app is open.",
    fix: "Reconnect Wi-Fi, wait 30–60 seconds for auto-recovery, then tap Sync in the app or refresh the client portal.",
  },
  {
    issue: "Pairing code not accepted",
    checks: "Codes are one-time, 6 characters, and expire in 10 minutes.",
    fix: "Generate a fresh code from /client → Add Screen and enter it exactly as shown.",
  },
  {
    issue: "Upload fails or is blocked",
    checks: "Each file must be ≤ 30 MB and total active storage must stay within 1,024 MB (1 GB cloud quota).",
    fix: "Export a compressed 1080p MP4 (H.264/AAC), delete unused media to reclaim quota, then upload again.",
  },
  {
    issue: "Screen paired but shows no ads",
    checks: "Media is uploaded, screen is selected, and a playlist/assignment exists.",
    fix: "Select the screen, assign ads (Same or Different mode), then click START ADS ON SELECTED SCREENS.",
  },
  {
    issue: "Device storage/cache warning",
    checks: "Android player cache is capped at 500 MB and auto-cleans using LRU for non-playlist files.",
    fix: "Reduce very large playlists, keep files optimized, and allow the player to finish syncing before unplugging.",
  },
  {
    issue: "Ticker or proof-of-play not updating",
    checks: "Screen is online, ticker text saved to selected/all screens, and playback has occurred.",
    fix: "Save & Update Ticker again, confirm screen is playing, then export Proof-of-Play CSV from the selected date range.",
  },
];

export default function ManualPage() {
  const pdfPath = path.join(process.cwd(), "public", "docs", "adscreen-user-manual.pdf");
  const hasPdf = existsSync(pdfPath);
  const videoPath = path.join(process.cwd(), "public", "tutorials", "adscreen-tutorial.mp4");
  const hasVideo = existsSync(videoPath);

  return (
    <main className="min-h-screen bg-neutral-950 text-white font-sans print:bg-white print:text-black">
      <style>{`
        @media print {
          @page { margin: 14mm; }
          html, body { background: #ffffff !important; color: #000000 !important; }
          .manual-shell { max-width: 100% !important; padding: 0 !important; }
          .manual-card, .manual-table, .manual-step {
            break-inside: avoid;
            border-color: #d4d4d8 !important;
            background: #ffffff !important;
            color: #000000 !important;
            box-shadow: none !important;
          }
          .manual-muted { color: #3f3f46 !important; }
          .manual-accent { color: #b91c1c !important; }
          a { color: #111827 !important; text-decoration: underline; }
        }
      `}</style>

      <header className="sticky top-0 z-40 border-b border-neutral-800/80 bg-neutral-950/90 backdrop-blur print:hidden">
        <div className="manual-shell mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 shadow-lg shadow-red-900/40">
              <Monitor className="h-5 w-5 text-white" />
            </span>
            <span>
              <span className="block font-headline text-lg font-black uppercase tracking-tight">{APP_NAME}</span>
              <span className="block text-[10px] uppercase tracking-[0.2em] text-neutral-400">User Manual &amp; Video Guide</span>
            </span>
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-2 text-sm font-semibold">
            <Link href="/client" className="rounded-full border border-neutral-700 bg-neutral-900 px-4 py-2 text-neutral-200 transition hover:bg-neutral-800">Client Login</Link>
            <Link href="/download" className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-white transition hover:bg-red-700">
              <Download className="h-4 w-4" /> Download APK
            </Link>
          </nav>
        </div>
      </header>

      <div className="manual-shell mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 print:py-0">
        <section className="manual-card mb-8 rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-red-700/40 bg-red-950/40 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-red-300 mb-4">
            <BookOpen className="h-3.5 w-3.5" /> Setup &amp; Operations Manual
          </div>
          <h1 className="font-headline text-3xl font-black uppercase tracking-tight text-white sm:text-4xl print:text-black">
            AdScreen User Manual &amp; Video Guide
          </h1>
          <p className="manual-muted mt-3 max-w-3xl text-sm leading-relaxed text-neutral-300 sm:text-base">
            Complete 6-step guide for Android 7.0+ standees: connect Wi-Fi, install/update the APK, pair with a 6-character code, upload 1080x1920 posters/videos (≤ 30 MB each, 1 GB cloud quota, 500 MB auto-cleaning device cache), start ads, run the scrolling ticker, and export Proof-of-Play CSV reports.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 print:hidden">
            <ManualPrintButton />
            {hasPdf ? (
              <a
                href="/docs/adscreen-user-manual.pdf"
                download
                className="inline-flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800"
              >
                <FileDown className="h-4 w-4" /> Download PDF Manual
              </a>
            ) : null}
            <Link
              href="/download"
              className="inline-flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800"
            >
              <Download className="h-4 w-4" /> Go to APK Download
            </Link>
          </div>
          {!hasPdf && (
            <p className="manual-muted mt-4 text-xs text-neutral-400 print:hidden">
              PDF manual file is not bundled in this deployment yet. Use <span className="font-semibold text-neutral-200">Print / Save Manual as PDF</span> for an instant PDF copy.
            </p>
          )}
        </section>

        <section className="mb-8 print:hidden">
          <TutorialVideoPlayer videoSrc={hasVideo ? "/tutorials/adscreen-tutorial.mp4" : null} />
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="manual-step manual-card rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6">
            <p className="manual-accent text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">Step 1</p>
            <h2 className="mt-2 flex items-center gap-2 font-headline text-xl font-black uppercase tracking-tight text-white print:text-black"><Wifi className="h-5 w-5 text-red-500" /> Hardware Power-On &amp; Wi-Fi Setup</h2>
            <ul className="manual-muted mt-4 space-y-2 text-sm leading-relaxed text-neutral-300">
              <li>• Mount the Android standee securely, connect power and display cables, and turn the device on.</li>
              <li>• Connect to a stable 2.4 GHz or 5 GHz Wi-Fi network with internet access. Avoid captive portals.</li>
              <li>• Keep the device plugged in continuously. The player is designed to auto-recover Wi-Fi after power cuts and resume playback.</li>
              <li>• Set device date/time automatically and disable battery optimization for the AdScreen Player app if prompted.</li>
              <li>• Confirm the screen shows the AdScreen app ready/pairing state before moving to installation or pairing.</li>
            </ul>
          </section>

          <section className="manual-step manual-card rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6">
            <p className="manual-accent text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">Step 2</p>
            <h2 className="mt-2 flex items-center gap-2 font-headline text-xl font-black uppercase tracking-tight text-white print:text-black"><Download className="h-5 w-5 text-red-500" /> Installing / Updating the APK</h2>
            <ul className="manual-muted mt-4 space-y-2 text-sm leading-relaxed text-neutral-300">
              <li>• Download the latest signed Android Player APK from <Link href="/download" className="font-semibold text-red-400 underline-offset-2 hover:underline">/download</Link>.</li>
              <li>• On the Android device, allow installation from the browser/file manager when prompted, then install or update the app.</li>
              <li>• Open AdScreen Player and grant required permissions (network/storage/USB master-key support where applicable).</li>
              <li>• The release supports <strong className="text-white print:text-black">Android 7.0+ (API 24)</strong> and can be updated over-the-air when update checks are available.</li>
              <li>• After updates, verify the app launches to the pairing/ready screen and remains online.</li>
            </ul>
          </section>

          <section className="manual-step manual-card rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6">
            <p className="manual-accent text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">Step 3</p>
            <h2 className="mt-2 flex items-center gap-2 font-headline text-xl font-black uppercase tracking-tight text-white print:text-black"><Monitor className="h-5 w-5 text-red-500" /> Pairing a Screen With a 6-Character Code</h2>
            <ul className="manual-muted mt-4 space-y-2 text-sm leading-relaxed text-neutral-300">
              <li>• Sign in to the client portal at <Link href="/client" className="font-semibold text-red-400 underline-offset-2 hover:underline">/client</Link>.</li>
              <li>• Click <strong className="text-white print:text-black">Add Screen</strong> to generate a one-time 6-character pairing code (valid for 10 minutes).</li>
              <li>• Enter the code on the Android standee app to bind the device to your organization.</li>
              <li>• Once paired, the screen appears in Section 1 with online/offline state and live playback status.</li>
              <li>• If pairing expires or fails, generate a new code and try again on a stable network connection.</li>
            </ul>
          </section>

          <section className="manual-step manual-card rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6">
            <p className="manual-accent text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">Step 4</p>
            <h2 className="mt-2 flex items-center gap-2 font-headline text-xl font-black uppercase tracking-tight text-white print:text-black"><Download className="h-5 w-5 text-red-500 rotate-180" /> Uploading Posters/Videos &amp; Starting Ads</h2>
            <ul className="manual-muted mt-4 space-y-2 text-sm leading-relaxed text-neutral-300">
              <li>• Prepare creative in <strong className="text-white print:text-black">1080x1920 (portrait)</strong>. Supported uploads: JPG, PNG, WebP, MP4.</li>
              <li>• Upload limit: <strong className="text-white print:text-black">≤ 30 MB per file</strong>. Use compressed 1080p MP4 (H.264/AAC) for larger videos.</li>
              <li>• Cloud quota: <strong className="text-white print:text-black">1 GB total (1,024 MB)</strong>. Storage Used is calculated from active media items; deleting media removes the storage object immediately to reclaim quota.</li>
              <li>• Android player cache is capped at <strong className="text-white print:text-black">500 MB</strong> and auto-cleans with LRU/pruning of files not in the active playlist.</li>
              <li>• Select target screens, assign media (Same or Different content mode), set durations (5–60s), then click <strong className="text-white print:text-black">START ADS ON SELECTED SCREENS</strong>.</li>
            </ul>
          </section>

          <section className="manual-step manual-card rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6">
            <p className="manual-accent text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">Step 5</p>
            <h2 className="mt-2 flex items-center gap-2 font-headline text-xl font-black uppercase tracking-tight text-white print:text-black"><BookOpen className="h-5 w-5 text-red-500" /> Live Scrolling Ticker &amp; Proof-of-Play CSV</h2>
            <ul className="manual-muted mt-4 space-y-2 text-sm leading-relaxed text-neutral-300">
              <li>• In the Scrolling Ticker Bar section, enter your message, choose speed/direction, and apply to all screens or selected screens.</li>
              <li>• Click <strong className="text-white print:text-black">Save &amp; Update Ticker</strong> to push the ticker to online devices.</li>
              <li>• Use Proof-of-Play to review playback by date, screen, and media item.</li>
              <li>• Click <strong className="text-white print:text-black">Export CSV</strong> to download Proof-of-Play reports for audits, billing, or campaign verification.</li>
              <li>• Ensure screens remain online during playback so telemetry and reports stay accurate.</li>
            </ul>
          </section>

          <section className="manual-step manual-card rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6">
            <p className="manual-accent text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">Step 6</p>
            <h2 className="mt-2 font-headline text-xl font-black uppercase tracking-tight text-white print:text-black">Quick Troubleshooting Table &amp; PDF/Print</h2>
            <p className="manual-muted mt-3 text-sm text-neutral-300">
              Use the table below for common issues. For a field copy, click <strong className="text-white print:text-black">Print / Save Manual as PDF</strong> (uses your browser print dialog) or download the bundled PDF manual when available.
            </p>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-neutral-800 manual-table">
              <table className="min-w-full divide-y divide-neutral-800 text-left text-sm">
                <thead className="bg-neutral-950/80 print:bg-neutral-100">
                  <tr>
                    <th className="px-4 py-3 font-bold text-neutral-200 print:text-black">Issue</th>
                    <th className="px-4 py-3 font-bold text-neutral-200 print:text-black">What to Check</th>
                    <th className="px-4 py-3 font-bold text-neutral-200 print:text-black">Fix</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 bg-neutral-900/40 print:bg-white">
                  {troubleshootingRows.map((row) => (
                    <tr key={row.issue}>
                      <td className="px-4 py-3 font-semibold text-white align-top print:text-black">{row.issue}</td>
                      <td className="manual-muted px-4 py-3 text-neutral-300 align-top">{row.checks}</td>
                      <td className="manual-muted px-4 py-3 text-neutral-300 align-top">{row.fix}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 print:hidden">
              <ManualPrintButton />
              {hasPdf ? (
                <a href="/docs/adscreen-user-manual.pdf" download className="inline-flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800">
                  <FileDown className="h-4 w-4" /> Download PDF Manual
                </a>
              ) : null}
            </div>
          </section>
        </div>

        <footer className="manual-muted mt-8 border-t border-neutral-800 pt-6 text-xs text-neutral-500 print:border-neutral-300 print:text-neutral-600">
          <p>
            Need the latest player? Visit <Link href="/download" className="underline">/download</Link>. Need to manage screens and ads? Visit <Link href="/client" className="underline">/client</Link>. This manual is optimized for on-screen viewing and browser Print / Save as PDF.
          </p>
        </footer>
      </div>
    </main>
  );
}
