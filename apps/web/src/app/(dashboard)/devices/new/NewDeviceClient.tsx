"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Monitor, Copy, Check, Clock, Shield, Sparkles, Loader2 } from "lucide-react";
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
      notes,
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
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Devices
        </Link>
      </div>

      {!result ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3 pb-6 border-b border-slate-100">
            <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
              <Monitor className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Pair New Android Screen</h1>
              <p className="text-sm text-slate-500">
                Generate an enrollment code to link a physical display or TV player.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Screen / Device Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Reception Lobby Main Screen"
                className="mt-1 w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Device Group</label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="mt-1 w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">No Group (Standalone)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Kiosk Exit PIN (4 to 8 digits)
              </label>
              <input
                type="password"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="1234"
                className="mt-1 w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-slate-400 mt-1">
                Technicians on-site can exit fullscreen kiosk mode by tapping the 5 hidden corner taps and entering this PIN.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Location Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Ground floor lobby, next to elevator bank A."
                className="mt-1 w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <Link
                href="/devices"
                className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting || !name.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 transition"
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
        <div className="rounded-xl border border-indigo-100 bg-white p-8 shadow-md space-y-6 text-center">
          <div className="inline-flex items-center justify-center p-3 rounded-full bg-indigo-50 text-indigo-600">
            <Monitor className="h-8 w-8" />
          </div>

          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Pairing Code Generated
            </span>
            <h2 className="text-2xl font-bold text-slate-900 mt-1">{result.device_name}</h2>
            <p className="text-sm text-slate-500 mt-1">
              Enter this pairing code into the Android player app on your display.
            </p>
          </div>

          {/* Big Pairing Code */}
          <div className="max-w-md mx-auto p-6 rounded-2xl bg-slate-900 text-white shadow-inner flex flex-col items-center justify-center">
            <p className="text-xs uppercase tracking-widest text-slate-400 mb-2 font-medium">
              6-Character Pairing Code
            </p>
            <div className="text-4xl sm:text-5xl font-mono font-extrabold tracking-widest text-indigo-400">
              {result.pairing_code.slice(0, 3)} {result.pairing_code.slice(3)}
            </div>

            <button
              onClick={copyToClipboard}
              className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Code
                </>
              )}
            </button>
          </div>

          {/* Expiration Timer */}
          <div className="flex items-center justify-center gap-2 text-sm text-amber-700 bg-amber-50 py-2.5 px-4 rounded-xl border border-amber-200 max-w-md mx-auto">
            <Clock className="h-4 w-4" />
            <span>
              Expires in <strong>{formatTimer(timeLeft)}</strong>
            </span>
          </div>

          {/* Instructions */}
          <div className="text-left bg-slate-50 rounded-xl p-4 text-xs text-slate-600 space-y-2 border border-slate-200">
            <p className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-indigo-600" />
              Android Setup Steps:
            </p>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Launch the AdScreen Player app on your Android display or TV.</li>
              <li>Tap <strong>&ldquo;Pair Screen&rdquo;</strong> on the setup screen.</li>
              <li>Type the 6-character code above and press Connect.</li>
              <li>The device will register, download the latest manifest, and begin playback.</li>
            </ol>
          </div>

          <div className="pt-2 flex justify-center gap-3">
            <Link
              href={`/devices/${result.device_id}`}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 transition"
            >
              View Device Status
            </Link>
            <Link
              href="/devices"
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              Return to Devices
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
