import { APP_NAME } from "@/lib/constants";
import { Monitor, ShieldCheck, HardDrive, Wifi } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 text-slate-900">
      <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6 border-b border-slate-100 pb-5">
          <div className="h-10 w-10 rounded-lg bg-slate-900 text-white flex items-center justify-center font-semibold text-lg">
            AS
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{APP_NAME}</h1>
            <p className="text-xs text-slate-500 font-medium">Digital Advertising & Kiosk Management SaaS</p>
          </div>
          <span className="ml-auto inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            Phase 0 Scaffold Active
          </span>
        </div>

        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
          The central management platform is initialized and configured. The native Android player connects to this console via secure pairing codes, downloads verified playlists, and maintains reliable offline-first playback.
        </p>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-lg border border-slate-100 bg-slate-50/50">
            <div className="flex items-center gap-2 mb-1.5 text-slate-800 font-medium text-xs">
              <Monitor className="w-4 h-4 text-slate-500" />
              <span>Android Player Engine</span>
            </div>
            <p className="text-xs text-slate-500">Media3 ExoPlayer & Coil with full offline LRU cache</p>
          </div>

          <div className="p-4 rounded-lg border border-slate-100 bg-slate-50/50">
            <div className="flex items-center gap-2 mb-1.5 text-slate-800 font-medium text-xs">
              <ShieldCheck className="w-4 h-4 text-slate-500" />
              <span>Lockdown & Kiosk</span>
            </div>
            <p className="text-xs text-slate-500">Device Owner LockTask, PBKDF2 offline PIN & emergency recovery</p>
          </div>

          <div className="p-4 rounded-lg border border-slate-100 bg-slate-50/50">
            <div className="flex items-center gap-2 mb-1.5 text-slate-800 font-medium text-xs">
              <HardDrive className="w-4 h-4 text-slate-500" />
              <span>Multi-Tenant DB & Storage</span>
            </div>
            <p className="text-xs text-slate-500">PostgreSQL with Row Level Security & 50MB direct upload safety</p>
          </div>

          <div className="p-4 rounded-lg border border-slate-100 bg-slate-50/50">
            <div className="flex items-center gap-2 mb-1.5 text-slate-800 font-medium text-xs">
              <Wifi className="w-4 h-4 text-slate-500" />
              <span>Edge Device API</span>
            </div>
            <p className="text-xs text-slate-500">ETag 304 manifests, batched event queues & FCM push delivery</p>
          </div>
        </div>

        <div className="text-xs text-slate-400 border-t border-slate-100 pt-4 flex justify-between items-center">
          <span>Target Architecture: Next.js App Router + Android Kotlin</span>
          <span>Status: Verified Ready for Phase 1</span>
        </div>
      </div>
    </main>
  );
}
