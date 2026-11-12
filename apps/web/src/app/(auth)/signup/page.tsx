"use client";

import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";

export default function SignupPage() {
  return (
    <div className="py-2 text-center">
      <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="w-6 h-6" />
      </div>

      <h2 className="text-lg font-black text-neutral-900 mb-1">
        Client Account Provisioning
      </h2>
      <p className="text-xs text-neutral-500 mb-6 leading-relaxed max-w-sm mx-auto">
        AdScreen Platform is a commercial digital standee management platform. Client accounts and display quotas are provisioned exclusively by your Platform Administrator.
      </p>

      <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-left text-xs text-neutral-600 space-y-2.5 mb-6">
        <div className="flex items-start gap-2">
          <span className="font-bold text-neutral-900">1.</span>
          <span>If you are an onboarded client, please sign in with the email and password provided by your administrator.</span>
        </div>
        <div className="flex items-start gap-2">
          <span className="font-bold text-neutral-900">2.</span>
          <span>To request a new digital standee license or onboarding credentials, please contact your organization&apos;s platform administrator.</span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <Link
          href="/login?portal=client"
          className="w-full py-3 px-4 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Client Sign In</span>
        </Link>
      </div>
    </div>
  );
}
