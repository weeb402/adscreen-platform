"use client";

import { useState } from "react";
import Link from "next/link";
import { forgotPassword } from "@/app/auth/actions";
import { Loader2, AlertCircle, CheckCircle } from "lucide-react";

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await forgotPassword(formData);

    if (result?.error) {
      setError(result.error);
    } else if (result?.success) {
      setSuccess("Instructions have been sent to your email. Please check your inbox and spam folder.");
    }
    setLoading(false);
  }

  return (
    <div>
      <h2 className="text-lg font-black text-neutral-900 mb-1">Reset your password</h2>
      <p className="text-xs text-neutral-500 mb-6">
        Enter the email associated with your account to receive recovery instructions.
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 flex items-start gap-2.5 text-xs text-green-700">
          <CheckCircle className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-neutral-900 mb-1.5" htmlFor="email">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="Enter your email address"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#D60002] focus:border-transparent transition-all"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 px-4 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#D60002] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{loading ? "Sending link..." : "Send password reset link"}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-neutral-100 text-center text-xs text-neutral-500">
        Remembered your password?{" "}
        <Link href="/login" className="font-bold text-[#D60002] hover:underline">
          Return to sign in
        </Link>
      </div>
    </div>
  );
}
