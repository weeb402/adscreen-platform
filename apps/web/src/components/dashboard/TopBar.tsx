import { ShieldCheck, Wifi } from "lucide-react";

interface TopBarProps {
  orgName: string;
}

export function TopBar({ orgName }: TopBarProps) {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between sticky top-0 z-10 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          Organization
        </span>
        <span className="text-sm font-bold text-slate-900 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200/80">
          {orgName}
        </span>
      </div>

      <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px]">
          <Wifi className="w-3.5 h-3.5 text-emerald-600" />
          <span>Device Gateway Operational</span>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 text-slate-700 border border-slate-200 text-[11px]">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
          <span>RLS Enforced</span>
        </div>
      </div>
    </header>
  );
}
