"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Monitor,
  Copy,
  Check,
  Clock,
  Shield,
  Sparkles,
  Loader2,
  Smartphone,
  Tv,
  CheckCircle2,
} from "lucide-react";
import { createDevice } from "@/app/devices/actions";

interface GroupOption {
  id: string;
  name: string;
}

export default function NewDeviceClient({ groups }: { groups: GroupOption[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState("");
  const [pin, setPin] = useState("1234");
  const [orientation, setOrientation] = useState<"portrait" | "landscape" | "auto">("portrait");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Result state
  const [result, setResult] = useState<{
    device_id: string;
    device_name: string;
    pairing_code: string;
    expires_at: string;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(900); // 15 mins in sec

  useEffect(() => {
    if (!result) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((new Date(result.expires_at).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [result]);

  const handleSubmit = async (e: React.FormEvent) => {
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
  };

  const copyToClipboard = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.pairing_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/devices"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-teal-950 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Screens &amp; Standees</span>
        </Link>
      </div>

      {!result ? (
        <div className="rounded-2xl border border-ivory-300 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3.5 pb-6 border-b border-ivory-200">
            <div className="p-3 rounded-xl bg-teal-50 text-teal-900 border border-teal-200">
              <Monitor className="h-6 w-6 text-teal-800" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-teal-950">Pair New Standee or Screen</h1>
              <p className="text-xs text-stone-500 mt-0.5">
                Android Standee, Smart TV ya Tablet ko connect karne ke liye 6-digit code generate karein.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-coral-50 border border-coral-200 text-xs text-coral-800 font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-teal-950 mb-1">
                Screen / Standee Name <span className="text-coral-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ground Floor Standee 1 ya Reception 55-inch TV"
                className="w-full px-3.5 py-2.5 border border-ivory-300 rounded-xl text-sm bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900 shadow-sm"
              />
            </div>

            {/* Screen Orientation Choice */}
            <div>
              <label className="block text-xs font-bold text-teal-950 mb-1.5">
                Display Format / Orientation
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOrientation("portrait")}
                  className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 ${
                    orientation === "portrait"
                      ? "border-coral-500 bg-coral-50/40 text-teal-950 ring-1 ring-coral-500"
                      : "border-ivory-300 bg-white text-stone-700 hover:bg-ivory-50"
                  }`}
                >
                  <Smartphone className="w-5 h-5 text-coral-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">Portrait (9:16 Vertical Standee)</div>
                    <div className="text-[11px] text-stone-500 mt-0.5">Ideal for retail standees &amp; vertical kiosks.</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOrientation("landscape")}
                  className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 ${
                    orientation === "landscape"
                      ? "border-coral-500 bg-coral-50/40 text-teal-950 ring-1 ring-coral-500"
                      : "border-ivory-300 bg-white text-stone-700 hover:bg-ivory-50"
                  }`}
                >
                  <Tv className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">Landscape (16:9 TV / Wall)</div>
                    <div className="text-[11px] text-stone-500 mt-0.5">Ideal for horizontal LED TVs &amp; billboard screens.</div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-teal-950 mb-1">Screen Group (Optional)</label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-ivory-300 rounded-xl text-sm bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900 shadow-sm"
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
              <label className="block text-xs font-bold text-teal-950 mb-1">
                Kiosk Exit PIN (4 to 8 digits)
              </label>
              <input
                type="password"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="1234"
                className="w-full px-3.5 py-2.5 border border-ivory-300 rounded-xl text-sm bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900 shadow-sm"
              />
              <p className="text-[11px] text-stone-500 mt-1">
                On-site standee par fullscreen kiosk se bahar nikalne ke liye 5-corner tap karke ye PIN daala jata hai (Default: 1234).
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-teal-950 mb-1">Location Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Ground floor entry gate, near reception."
                className="w-full px-3.5 py-2 border border-ivory-300 rounded-xl text-sm bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900 shadow-sm"
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <Link
                href="/devices"
                className="px-4 py-2.5 border border-ivory-300 rounded-xl text-xs font-bold text-stone-700 hover:bg-ivory-100 transition"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting || !name.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-coral-500 hover:bg-coral-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-coral-500/20 disabled:opacity-50 transition"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Code...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Pairing Code
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Result Pairing Code Card */
        <div className="rounded-2xl border border-ivory-300 bg-white p-8 shadow-md space-y-6 text-center">
          <div className="inline-flex items-center justify-center p-3.5 rounded-2xl bg-teal-50 text-teal-900 border border-teal-200">
            <Monitor className="h-8 w-8 text-coral-500" />
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-coral-600 px-2.5 py-0.5 rounded-full bg-coral-50 border border-coral-200">
              Pairing Code Generated
            </span>
            <h2 className="text-2xl font-extrabold text-teal-950 mt-2">{result.device_name}</h2>
            <p className="text-xs text-stone-500 mt-1">
              Apne Android Standee ya TV player app me ye 6-digit code enter karein.
            </p>
          </div>

          {/* Big Pairing Code */}
          <div className="max-w-md mx-auto p-6 rounded-2xl bg-teal-950 text-white shadow-xl flex flex-col items-center justify-center border border-teal-900">
            <p className="text-[11px] uppercase tracking-widest text-teal-300 mb-2 font-bold">
              6-Character Standee Pairing Code
            </p>
            <div className="text-4xl sm:text-5xl font-mono font-extrabold tracking-widest text-coral-400">
              {result.pairing_code.slice(0, 3)} {result.pairing_code.slice(3)}
            </div>

            <button
              onClick={copyToClipboard}
              className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-900 text-xs font-semibold text-teal-100 hover:bg-teal-800 transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Code Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-coral-400" />
                  Copy Pairing Code
                </>
              )}
            </button>
          </div>

          {/* Expiration Timer */}
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-amber-900 bg-amber-50 py-2.5 px-4 rounded-xl border border-amber-200 max-w-md mx-auto">
            <Clock className="h-4 w-4 text-amber-700" />
            <span>
              Expires in <strong>{formatTimer(timeLeft)}</strong> (15 minutes window)
            </span>
          </div>

          {/* Step-by-Step Instructions */}
          <div className="text-left bg-ivory-100 rounded-xl p-5 text-xs text-stone-700 space-y-2.5 border border-ivory-300">
            <p className="font-bold text-teal-950 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-coral-500" />
              Standee Par Connect Kaise Karein:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 pl-1 leading-relaxed">
              <li>Standee par pre-installed <strong>AdScreen Player APK</strong> open karein.</li>
              <li>Screen par <strong>&ldquo;Pair Screen&rdquo;</strong> button par click karein.</li>
              <li>Upar diya gaya 6-character code screen par type karein aur <strong>Connect</strong> dabayein.</li>
              <li>Standee immediately connect hokar high-resolution ad playlist download karegi aur continuous loop me play hona shuru ho jayegi!</li>
            </ol>
          </div>

          <div className="pt-2 flex justify-center gap-3">
            <Link
              href={`/devices/${result.device_id}`}
              className="rounded-xl bg-coral-500 hover:bg-coral-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition"
            >
              View Device Status
            </Link>
            <Link
              href="/devices"
              className="rounded-xl border border-ivory-300 px-4 py-2.5 text-xs font-bold text-stone-700 hover:bg-ivory-100 transition"
            >
              Return to Screens
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
