import { APP_NAME } from "@/lib/constants";
import { Monitor } from "lucide-react";
import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-slate-50 text-slate-900">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-3">
            <div className="h-10 w-10 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold">
              <Monitor className="w-5 h-5 text-emerald-400" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              {APP_NAME}
            </span>
          </Link>
          <p className="text-xs text-slate-500 font-medium">
            Digital Advertising & Kiosk Management Platform
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
          {children}
        </div>
      </div>
    </div>
  );
}
