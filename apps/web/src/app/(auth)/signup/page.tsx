"use client";

import { useState } from "react";
import Link from "next/link";
import { signup, resendConfirmation } from "@/app/auth/actions";
import { Loader2, AlertCircle, MailCheck, ArrowRight, RefreshCw, CheckCircle2 } from "lucide-react";

export default function SignupPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  // State to track if confirmation screen should be shown
  const [confirmationState, setConfirmationState] = useState<{
    email: string;
    orgName: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await signup(formData);

    if (result?.error) {
      setError(result.error);
      setLoading(false);
    } else if (result?.needsEmailConfirmation && result.email) {
      setConfirmationState({
        email: result.email,
        orgName: result.orgName || "Your Network",
      });
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!confirmationState?.email) return;
    setResending(true);
    setResendNotice(null);
    const res = await resendConfirmation(confirmationState.email);
    if (res?.error) {
      setResendNotice(`Error: ${res.error}`);
    } else {
      setResendNotice("Naya confirmation link bhej diya gaya hai. Kripya check karein!");
    }
    setResending(false);
  }

  // If waiting for email verification, show the friendly confirmation screen
  if (confirmationState) {
    return (
      <div className="text-center py-2">
        <div className="w-16 h-16 rounded-2xl bg-coral-50 border border-coral-200 text-coral-500 mx-auto flex items-center justify-center mb-5 shadow-sm">
          <MailCheck className="w-8 h-8" />
        </div>

        <span className="inline-block px-3 py-1 rounded-full bg-teal-50 text-teal-900 border border-teal-200 text-xs font-semibold mb-3">
          Verification Required
        </span>

        <h2 className="text-xl font-bold text-teal-950 mb-2">
          Email Confirmation Link Bheja Gaya Hai!
        </h2>

        <p className="text-xs text-stone-600 mb-6 leading-relaxed max-w-sm mx-auto">
          Humne <strong className="text-teal-950">{confirmationState.email}</strong> par confirmation mail bheja hai.
          Kripya apna <span className="font-semibold text-stone-900">Inbox</span> (ya Spam folder) check karke link par click karein.
        </p>

        <div className="p-4 rounded-xl bg-ivory-100 border border-ivory-300 text-left mb-6 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-950">
            <CheckCircle2 className="w-4 h-4 text-teal-800 shrink-0" />
            <span>Step 1: Apni email open karein</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-950">
            <CheckCircle2 className="w-4 h-4 text-teal-800 shrink-0" />
            <span>Step 2: &quot;Confirm your email&quot; link par click karein</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-950">
            <CheckCircle2 className="w-4 h-4 text-teal-800 shrink-0" />
            <span>Step 3: Niche button se Login karein aur screen manage karein</span>
          </div>
        </div>

        {resendNotice && (
          <div className="mb-4 p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
            {resendNotice}
          </div>
        )}

        <div className="space-y-3">
          <Link
            href="/login?confirmed=pending"
            className="w-full py-2.5 px-4 bg-coral-500 hover:bg-coral-600 text-white text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center justify-center gap-2"
          >
            <span>Confirm Karne Ke Baad Sign In Karein</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="w-full py-2 px-4 bg-white hover:bg-ivory-50 text-stone-700 border border-ivory-300 text-xs font-medium rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-stone-500 ${resending ? "animate-spin" : ""}`} />
            <span>{resending ? "Bhej rahe hain..." : "Email Dobara Bhejein (Resend)"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-semibold mb-2">
          New Signage Account
        </span>
        <h2 className="text-xl font-bold text-teal-950 tracking-tight">Create Organization</h2>
        <p className="text-xs text-stone-500 mt-1">
          Apna ad network initialize karein aur screens/standees control karein.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-coral-50 border border-coral-200 flex items-start gap-2.5 text-xs text-coral-700">
          <AlertCircle className="w-4 h-4 text-coral-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-teal-950 mb-1.5" htmlFor="orgName">
            Organization or Business Name (e.g. DH Infotech)
          </label>
          <input
            id="orgName"
            name="orgName"
            type="text"
            required
            defaultValue="DH Infotech"
            placeholder="e.g. DH Infotech Solutions"
            className="w-full px-3 py-2 text-sm bg-white border border-ivory-300 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-900 focus:border-transparent transition-all shadow-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-teal-950 mb-1.5" htmlFor="email">
            Admin Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="owner@example.com"
            className="w-full px-3 py-2 text-sm bg-white border border-ivory-300 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-900 focus:border-transparent transition-all shadow-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-teal-950 mb-1.5" htmlFor="password">
            Password (min. 8 characters)
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="••••••••"
            className="w-full px-3 py-2 text-sm bg-white border border-ivory-300 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-900 focus:border-transparent transition-all shadow-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 bg-coral-500 hover:bg-coral-600 text-white text-xs font-semibold rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-coral-500 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{loading ? "Creating organization..." : "Create Organization & Owner Account"}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-ivory-200 text-center text-xs text-stone-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-teal-900 hover:underline">
          Sign in here
        </Link>
      </div>
    </div>
  );
}
