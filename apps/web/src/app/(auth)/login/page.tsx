"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { login, resendConfirmation } from "@/app/auth/actions";
import { Loader2, AlertCircle, Info, RefreshCw, CheckCircle2 } from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  const confirmedParam = searchParams.get("confirmed");

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setResendMsg(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await login(formData);

    if (result?.error) {
      setError(result.error);
      if (result.unconfirmed && result.email) {
        setUnconfirmedEmail(result.email);
      }
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!unconfirmedEmail) return;
    setResending(true);
    setResendMsg(null);
    const res = await resendConfirmation(unconfirmedEmail);
    if (res?.error) {
      setResendMsg(`Error: ${res.error}`);
    } else {
      setResendMsg("A new verification link has been sent to your email!");
    }
    setResending(false);
  }

  return (
    <div>
      <div className="mb-6">
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-semibold mb-2">
          AdScreen Console
        </span>
        <h2 className="text-xl font-bold text-teal-950 tracking-tight">Sign in to console</h2>
        <p className="text-xs text-stone-500 mt-1">
          Enter your credentials to access your advertising network and screens.
        </p>
      </div>

      {confirmedParam === "pending" && (
        <div className="mb-4 p-3 rounded-lg bg-teal-50 border border-teal-200 flex items-start gap-2.5 text-xs text-teal-900">
          <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <span>
            Please click the verification link in your email, then sign in below. Your dashboard will launch automatically.
          </span>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-coral-50 border border-coral-200 flex flex-col gap-2 text-xs text-coral-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-coral-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {unconfirmedEmail && (
            <div className="pt-2 border-t border-coral-200/80 flex items-center justify-between">
              <span className="text-[11px] text-coral-700">Didn&apos;t receive the link?</span>
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="inline-flex items-center gap-1 font-semibold text-coral-800 underline hover:text-coral-950 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${resending ? "animate-spin" : ""}`} />
                <span>{resending ? "Sending..." : "Resend Verification Link"}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {resendMsg && (
        <div className="mb-4 p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{resendMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-teal-950 mb-1.5" htmlFor="email">
            Email address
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
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-teal-950" htmlFor="password">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-stone-500 hover:text-teal-900 transition-colors"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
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
          <span>{loading ? "Signing in..." : "Sign in to Dashboard"}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-ivory-200 text-center text-xs text-stone-500">
        Don&apos;t have an account yet?{" "}
        <Link href="/signup" className="font-semibold text-teal-900 hover:underline">
          Create organization account
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-center py-6 text-xs text-stone-400">Loading form...</div>}>
      <LoginForm />
    </Suspense>
  );
}
