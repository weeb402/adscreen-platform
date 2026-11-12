"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { login } from "@/app/auth/actions";
import {
  Loader2,
  AlertCircle,
  Shield,
  User,
  Lock,
  Mail,
  Eye,
  EyeOff,
} from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  const initialPortal = (searchParams.get("portal") as "admin" | "client") || "admin";
  const initialError = searchParams.get("error");

  const [portal, setPortal] = useState<"admin" | "client">(initialPortal);
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    formData.set("portal", portal);
    formData.set("email", email.trim());
    formData.set("password", password);

    const result = await login(formData);

    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  }

  return (
    <div>
      {/* 1. Dual Portal Selector Tabs */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-100 rounded-2xl mb-6 border border-neutral-200">
        <button
          type="button"
          onClick={() => {
            setPortal("admin");
            setError(null);
          }}
          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            portal === "admin"
              ? "bg-white text-neutral-900 shadow-sm border border-neutral-200/80"
              : "text-neutral-500 hover:text-neutral-800"
          }`}
        >
          <Shield className={`w-3.5 h-3.5 ${portal === "admin" ? "text-[#D60002]" : "text-neutral-400"}`} />
          <span>Admin Portal</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setPortal("client");
            setError(null);
          }}
          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            portal === "client"
              ? "bg-white text-neutral-900 shadow-sm border border-neutral-200/80"
              : "text-neutral-500 hover:text-neutral-800"
          }`}
        >
          <User className={`w-3.5 h-3.5 ${portal === "client" ? "text-[#D60002]" : "text-neutral-400"}`} />
          <span>Client Portal</span>
        </button>
      </div>

      <div className="mb-5">
        <h2 className="text-xl font-black text-neutral-900 tracking-tight">
          {portal === "admin" ? "Super Admin Console" : "Client Standee Portal"}
        </h2>
        <p className="text-xs text-neutral-500 mt-1">
          {portal === "admin"
            ? "Platform management console: client accounts, fleet monitoring & remote controls."
            : "Commercial client console: pair standee screens, upload ads & manage loops."}
        </p>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <input type="hidden" name="portal" value={portal} />

        <div>
          <label className="block text-xs font-bold text-neutral-900 mb-1.5" htmlFor="email">
            {portal === "admin" ? "Admin Email Address" : "Client Email Address"}
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#D60002] focus:border-transparent transition-all font-mono"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-neutral-900" htmlFor="password">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-neutral-500 hover:text-[#D60002] transition-colors"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-neutral-300 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#D60002] focus:border-transparent transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition p-1 focus:outline-none cursor-pointer"
              title={showPassword ? "Hide password" : "Show password"}
              aria-label={showPassword ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 px-4 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#D60002] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            {loading
              ? "Authenticating..."
              : portal === "admin"
              ? "Sign in to Admin Console"
              : "Sign in to Client Portal"}
          </span>
        </button>
      </form>

      {/* Admin Provisioning Notice */}
      <div className="mt-6 pt-5 border-t border-neutral-100 text-center text-xs text-neutral-500 leading-relaxed">
        <span className="font-semibold text-neutral-700">Client Access Notice: </span>
        Client accounts and standee quotas are provisioned exclusively by Platform Administrators. Contact your Admin to receive onboarding credentials.
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-center py-6 text-xs text-neutral-400">Loading portal...</div>}>
      <LoginForm />
    </Suspense>
  );
}
