"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import { signOut } from "@/app/auth/actions";
import {
  LayoutDashboard,
  Monitor,
  Layers,
  Image,
  ListVideo,
  CalendarClock,
  Terminal,
  BarChart3,
  Building,
  Users,
  UserCircle,
  ShieldAlert,
  LogOut,
} from "lucide-react";
import clsx from "clsx";

interface SidebarProps {
  userEmail: string;
  orgName: string;
  role: string;
}

export function Sidebar({ userEmail, orgName, role }: SidebarProps) {
  const pathname = usePathname();

  const navigation = [
    { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
    { name: "Devices", href: "/devices", icon: Monitor },
    { name: "Device Groups", href: "/groups", icon: Layers },
    { name: "Media Assets", href: "/media", icon: Image },
    { name: "Playlists", href: "/playlists", icon: ListVideo },
    { name: "Campaigns", href: "/campaigns", icon: CalendarClock },
    { name: "Remote Commands", href: "/commands", icon: Terminal },
    { name: "Playback Analytics", href: "/analytics", icon: BarChart3 },
  ];

  const settingsNav = [
    { name: "Organization", href: "/settings/organization", icon: Building },
    { name: "Team & Roles", href: "/settings/members", icon: Users },
    { name: "My Profile", href: "/settings/profile", icon: UserCircle },
    { name: "Audit Trail", href: "/settings/audit-log", icon: ShieldAlert },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 h-screen sticky top-0 border-r border-slate-800">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-6 border-b border-slate-800/80 gap-3">
        <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm">
          <Monitor className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-sm text-white tracking-tight truncate">{APP_NAME}</div>
          <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span className="truncate">{orgName}</span>
          </div>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Signage Console
          </div>
          <nav className="space-y-0.5">
            {navigation.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors",
                    isActive
                      ? "bg-slate-800 text-white font-semibold"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/50"
                  )}
                >
                  <Icon className={clsx("w-4 h-4 shrink-0", isActive ? "text-emerald-400" : "text-slate-400")} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Administration
          </div>
          <nav className="space-y-0.5">
            {settingsNav.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors",
                    isActive
                      ? "bg-slate-800 text-white font-semibold"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/50"
                  )}
                >
                  <Icon className={clsx("w-4 h-4 shrink-0", isActive ? "text-emerald-400" : "text-slate-400")} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* User & Session Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center justify-between p-2 rounded-lg">
          <div className="min-w-0 pr-2">
            <div className="text-xs font-medium text-white truncate">{userEmail}</div>
            <div className="text-[10px] text-slate-400 capitalize">{role}</div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              title="Sign out"
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-md transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
