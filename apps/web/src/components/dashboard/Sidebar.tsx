"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { Logo } from "@/components/brand/Logo";
import {
  LayoutDashboard,
  Monitor,
  Layers,
  Image as ImageIcon,
  ListVideo,
  CalendarClock,
  Building,
  Users,
  UserCircle,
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
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Screens & Standees", href: "/devices", icon: Monitor },
    { name: "Screen Groups", href: "/groups", icon: Layers },
    { name: "Ad Creatives (Media)", href: "/media", icon: ImageIcon },
    { name: "Playlists", href: "/playlists", icon: ListVideo },
    { name: "Campaigns", href: "/campaigns", icon: CalendarClock },
  ];

  const settingsNav = [
    { name: "Organization", href: "/settings/organization", icon: Building },
    { name: "Team & Roles", href: "/settings/members", icon: Users },
    { name: "Profile", href: "/settings/profile", icon: UserCircle },
  ];

  return (
    <aside className="w-64 bg-black text-neutral-200 flex flex-col shrink-0 h-screen sticky top-0 border-r border-neutral-800 font-sans">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-5 border-b border-neutral-800 bg-black">
        <Logo dark href="/client" />
      </div>

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            Screen Management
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
                    "flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group",
                    isActive
                      ? "bg-neutral-900 text-white border-l-2 border-[#D60002] pl-2.5"
                      : "text-neutral-400 hover:text-white hover:bg-neutral-900/60"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={clsx(
                        "w-4 h-4 shrink-0 transition-colors",
                        isActive ? "text-[#D60002]" : "text-neutral-500 group-hover:text-neutral-300"
                      )}
                    />
                    <span className="truncate">{item.name}</span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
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
                    "flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors",
                    isActive
                      ? "bg-neutral-900 text-white border-l-2 border-[#D60002] pl-2.5"
                      : "text-neutral-400 hover:text-white hover:bg-neutral-900/60"
                  )}
                >
                  <Icon
                    className={clsx(
                      "w-4 h-4 shrink-0",
                      isActive ? "text-[#D60002]" : "text-neutral-500"
                    )}
                  />
                  <span className="truncate">{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* User & Session Footer */}
      <div className="p-3 border-t border-neutral-800 bg-black">
        <div className="flex items-center justify-between p-2 rounded-xl bg-neutral-900 border border-neutral-800">
          <div className="min-w-0 pr-2">
            <div className="text-xs font-bold text-white truncate">{orgName}</div>
            <div className="text-[10px] text-neutral-400 capitalize flex items-center gap-1 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
              <span>{role}</span>
            </div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              title="Sign out"
              className="p-1.5 text-neutral-400 hover:text-[#D60002] hover:bg-neutral-800 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
