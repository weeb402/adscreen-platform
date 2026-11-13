"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createDevice } from "@/app/devices/actions";
import { ANDROID_APK_URL } from "@/lib/constants";
import {
  Monitor,
  Smartphone,
  Tv,
  ArrowLeft,
  Copy,
  Check,
  Clock,
  Shield,
  Loader2,
  Laptop,
  Download,
} from "lucide-react";

interface ScreenGroup {
  id: string;
  name: string;
}

interface NewDeviceClientProps {
  groups: ScreenGroup[];
}

export default function NewDeviceClient({ groups }: NewDeviceClientProps) {
  const [name, setName] = useState("");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [groupId, setGroupId] = useState<string>("");
  const [pin, setPin] = useState("1234");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<{
    device_id: string;
    device_name: string;
    pairing_code: string;
    expires_at: string;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(15 * 60);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    setError(null);

    const res = await createDevice({
      name,
      group_id: groupId || null,
      pin,
      notes: `${notes}${notes ? " | " : ""}Orientation: ${orientation}`,
    });

    setIsSubmitting(false);

    if (res.error) {
      setError(res.error);
    } else if (res.success && res.pairing_code) {
      setResult({
        device_id: res.device_id,
        device_name: res.device_name,
        pairing_code: res.pairing_code,
        expires_at: res.expires_at,
      });
    }
  }

  const copyToClipboard = () => {
    if (!result?.pairing_code) return;
    navigator.clipboard.writeText(result.pairing_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    if (!result) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [result]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 font-sans">
      {/* Back button */}
      <div>
        <Link
          href="/devices"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Screens &amp; Standees</span>
        </Link>
      </div>

      {!result ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3.5 pb-6 border-b border-neutral-100">
            <div className="p-3 rounded-2xl bg-red-50 text-[#D60002] border border-red-100">
              <Monitor className="h-6 w-6 text-[#D60002]" />
            </div>
            <div>
              <h1 className="text-xl font-black text-neutral-900 tracking-tight">Pair New Standee or Screen</h1>
              <p className="text-xs text-neutral-500 mt-0.5">
                Generate an enrollment code to connect an Android standee, smart TV, or tablet.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-neutral-900 mb-1">
                Screen / Standee Name <span className="text-[#D60002]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Screen Name (Ground Floor Standee or Reception TV)"
                className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600 shadow-sm"
              />
            </div>

            {/* Screen Orientation Choice */}
            <div>
              <label className="block text-xs font-bold text-neutral-900 mb-1.5">
                Display Format / Orientation
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOrientation("portrait")}
                  className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 ${
                    orientation === "portrait"
                      ? "border-[#D60002] bg-red-50/50 text-neutral-900 ring-1 ring-red-600"
                      : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                  }`}
                >
                  <Smartphone className="w-5 h-5 text-[#D60002] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">Portrait (9:16 Vertical Standee)</div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">Ideal for retail standees &amp; vertical kiosks.</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOrientation("landscape")}
                  className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 ${
                    orientation === "landscape"
                      ? "border-[#D60002] bg-red-50/50 text-neutral-900 ring-1 ring-red-600"
                      : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                  }`}
                >
                  <Tv className="w-5 h-5 text-neutral-800 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">Landscape (16:9 TV / Wall)</div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">Ideal for horizontal LED TVs &amp; billboard screens.</div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-900 mb-1">Screen Group (Optional)</label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600 shadow-sm"
              >
                <option value="">No Group (Standalone Screen)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-900 mb-1">
                Kiosk Exit PIN (4 to 8 digits)
              </label>
              <input
                type="password"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="1234"
                className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600 shadow-sm"
              />
              <p className="text-[11px] text-neutral-500 mt-1">
                Used by technicians on-site to exit fullscreen kiosk mode by tapping 5 hidden corner taps (Default: 1234).
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-900 mb-1">Location Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Ground floor entry gate, near reception."
                className="w-full px-3.5 py-2 border border-neutral-200 rounded-xl text-sm bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600 shadow-sm"
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <Link
                href="/devices"
                className="px-4 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-100 rounded-full transition border border-neutral-200"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting || !name.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-[#D60002] hover:bg-red-700 px-6 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50 transition"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Code...
                  </>
                ) : (
                  "Generate Pairing Code"
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Result Pairing Code Card */
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm space-y-6 text-center">
          <div className="inline-flex items-center justify-center p-3.5 rounded-2xl bg-red-50 text-[#D60002] border border-red-100">
            <Monitor className="h-8 w-8 text-[#D60002]" />
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#D60002] px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200">
              Pairing Code Generated
            </span>
            <h2 className="text-2xl font-black text-neutral-900 tracking-tight mt-2">{result.device_name}</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Enter this pairing code into the AdScreen player app on your display.
            </p>
          </div>

          {/* Big Pairing Code */}
          <div className="max-w-md mx-auto p-6 rounded-2xl bg-black text-white shadow-xl flex flex-col items-center justify-center border border-neutral-800">
            <p className="text-[11px] uppercase tracking-widest text-neutral-400 mb-2 font-bold">
              6-Character Standee Pairing Code
            </p>
            <div className="text-4xl sm:text-5xl font-mono font-black tracking-widest text-red-500">
              {result.pairing_code}
            </div>

            <button
              onClick={copyToClipboard}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-neutral-900 text-xs font-bold text-neutral-200 hover:bg-neutral-800 border border-neutral-700 transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-green-400" />
                  Code Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-red-400" />
                  Copy Pairing Code
                </>
              )}
            </button>
          </div>

          {/* Expiration Timer */}
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-neutral-800 bg-neutral-100 py-2.5 px-4 rounded-xl border border-neutral-200 max-w-md mx-auto">
            <Clock className="h-4 w-4 text-neutral-600" />
            <span>
              Expires in <strong>{formatTimer(timeLeft)}</strong> (15 minutes window)
            </span>
          </div>

          {/* Step-by-Step Instructions */}
          <div className="text-left bg-neutral-50 rounded-2xl p-5 text-xs text-neutral-700 space-y-3 border border-neutral-200">
            <p className="font-bold text-neutral-900 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-[#D60002]" />
              Display Setup Instructions:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 pl-1 leading-relaxed">
              <li>Launch the <strong>AdScreen Player app</strong> on your Windows standee/PC or Android display.</li>
              <li>Enter the 6-character code above and press <strong>Connect</strong>.</li>
              <li>The display will register, download high-resolution ad media, and begin loop playback!</li>
            </ol>

            <div className="pt-2 border-t border-neutral-200 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-neutral-500">Don&apos;t have the player installed yet?</span>
              <a
                href="/downloads/AdScreen-Windows-Player.zip"
                download="AdScreen-Windows-Player.zip"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 text-[11px] font-bold transition shadow-xs"
              >
                <Laptop className="w-3 h-3 text-[#D60002]" />
                <span>Windows App (.exe)</span>
              </a>
              <a
                href={ANDROID_APK_URL}
                download="AdScreen-Standee-Player.apk"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 text-[11px] font-bold transition shadow-xs"
              >
                <Download className="w-3 h-3 text-neutral-700" />
                <span>Android APK</span>
              </a>
            </div>
          </div>

          <div className="pt-2 flex justify-center gap-3">
            <Link
              href={`/devices/${result.device_id}`}
              className="rounded-full bg-[#D60002] hover:bg-red-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition"
            >
              View Device Status
            </Link>
            <Link
              href="/devices"
              className="rounded-full border border-neutral-200 px-4 py-2.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50 transition"
            >
              Return to Screens
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
