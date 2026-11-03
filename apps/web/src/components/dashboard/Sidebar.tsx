"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import { signOut } from "@/app/auth/actions";
import { Logo } from "@/components/brand/Logo";
import {
  LayoutDashboard,
  Monitor,
  Layers,
  Image as ImageIcon,
  ListVideo,
  CalendarClock,
  Terminal,
  BarChart3,
  Building,
  Users,
  UserCircle,
  ShieldAlert,
  LogOut,
  Sparkles,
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
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, tag: "Overview" },
    { name: "Screens & Standees", href: "/devices", icon: Monitor, tag: "Hardware" },
    { name: "Screen Groups", href: "/groups", icon: Layers, tag: "Zones" },
    { name: "Ad Creatives (Media)", href: "/media", icon: ImageIcon, tag: "4K / HD" },
    { name: "Playlists & Timing", href: "/playlists", icon: ListVideo, tag: "Sequencing" },
    { name: "Live Ad Campaigns", href: "/campaigns", icon: CalendarClock, tag: "Broadcast" },
    { name: "Remote Control", href: "/commands", icon: Terminal, tag: "Telemetry" },
    { name: "Proof-of-Play Reports", href: "/analytics", icon: BarChart3, tag: "Insights" },
  ];

  const settingsNav = [
    { name: "Organization Settings", href: "/settings/organization", icon: Building },
    { name: "Team & Access Roles", href: "/settings/members", icon: Users },
    { name: "My Profile", href: "/settings/profile", icon: UserCircle },
    { name: "Audit Trail", href: "/settings/audit-log", icon: ShieldAlert },
  ];

  const displayOrg = (!orgName || orgName.toLowerCase() === "default network") ? "DH Infotech" : orgName;

  return (
    <aside className="w-64 bg-teal-950 text-stone-200 flex flex-col shrink-0 h-screen sticky top-0 border-r border-teal-900/50 shadow-xl">
      {/* Brand Header with Custom Logo */}
      <div className="h-16 flex items-center px-4 border-b border-teal-900/60 justify-between bg-teal-950/90 backdrop-blur">
        <Logo dark href="/dashboard" />
        <span className="text-[10px] font-bold text-teal-300/80 bg-teal-900/60 px-2 py-0.5 rounded-md border border-teal-800 truncate max-w-[85px]" title={displayOrg}>
          {displayOrg}
        </span>
      </div>

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-teal-400/70 flex items-center justify-between">
            <span>Signage Operations</span>
            <Sparkles className="w-3 h-3 text-coral-400" />
          </div>
          <nav className="space-y-1">
            {navigation.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all group",
                    isActive
                      ? "bg-teal-900/90 text-white font-semibold shadow-sm border-l-2 border-coral-500 pl-2.5"
                      : "text-stone-300 hover:text-white hover:bg-teal-900/40"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={clsx("w-4 h-4 shrink-0 transition-colors", isActive ? "text-coral-400" : "text-teal-400 group-hover:text-stone-200")} />
                    <span className="truncate">{item.name}</span>
                  </div>
                  {item.tag && (
                    <span className={clsx(
                      "text-[9px] px-1.5 py-0.5 rounded font-normal transition-colors",
                      isActive ? "bg-coral-500/20 text-coral-300 font-medium" : "text-teal-400/50 group-hover:text-teal-300/80"
                    )}>
                      {item.tag}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-teal-400/70">
            Account &amp; Security
          </div>
          <nav className="space-y-1">
            {settingsNav.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors",
                    isActive
                      ? "bg-teal-900/90 text-white font-semibold border-l-2 border-coral-500 pl-2.5"
                      : "text-stone-300 hover:text-white hover:bg-teal-900/40"
                  )}
                >
                  <Icon className={clsx("w-4 h-4 shrink-0", isActive ? "text-coral-400" : "text-teal-400")} />
                  <span className="truncate">{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* User & Session Footer */}
      <div className="p-3 border-t border-teal-900/60 bg-teal-950/95">
        <div className="flex items-center justify-between p-2 rounded-lg bg-teal-900/40 border border-teal-900/60">
          <div className="min-w-0 pr-2">
            <div className="text-xs font-semibold text-white truncate">{userEmail}</div>
            <div className="text-[10px] text-teal-300 capitalize flex items-center gap-1 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>{role}</span>
            </div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              title="Sign out"
              className="p-1.5 text-stone-400 hover:text-coral-400 hover:bg-teal-900 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
