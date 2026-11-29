"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Monitor,
  Plus,
  Search,
  Filter,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  Radio,
  Clock,
  HardDrive,
  MoreVertical,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { isEnrolledDeviceStatus } from "@/lib/device/status";

interface DeviceItem {
  id: string;
  name: string;
  notes?: string | null;
  group_id?: string | null;
  status: string;
  app_version?: string | null;
  kiosk_capability?: string | null;
  kiosk_active?: boolean | null;
  kiosk_desired?: boolean | null;
  last_seen_at?: string | null;
  last_sync_at?: string | null;
  storage_free_bytes?: number | null;
  device_groups?: any;
}

export default function DeviceListClient({ initialDevices }: { initialDevices: DeviceItem[] }) {
  const [devices] = useState<DeviceItem[]>(initialDevices);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filteredDevices = devices.filter((d) => {
    const groupName = Array.isArray(d.device_groups) ? d.device_groups[0]?.name : d.device_groups?.name;
    const matchesSearch =
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      (groupName || "").toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || d.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const activeCount = devices.filter((d) => isEnrolledDeviceStatus(d.status)).length;
  const pendingCount = devices.filter((d) => d.status === "pending").length;
  const kioskedCount = devices.filter((d) => d.kiosk_active).length;

  const formatBytes = (bytes?: number | null) => {
    if (!bytes) return "Unknown";
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  const formatLastSeen = (isoString?: string | null) => {
    if (!isoString) return "Never";
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Devices & Screens</h1>
          <p className="text-sm text-slate-500">
            Manage your Android players, enrollment, kiosk enforcement, and telemetry.
          </p>
        </div>
        <Link
          href="/devices/new"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 transition"
        >
          <Plus className="h-4 w-4" />
          Pair New Device
        </Link>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Enrolled</p>
              <p className="text-2xl font-bold text-slate-900">{devices.length}</p>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Active / Online</p>
              <p className="text-2xl font-bold text-emerald-600">{activeCount}</p>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Locked in Kiosk</p>
              <p className="text-2xl font-bold text-blue-600">{kioskedCount}</p>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Pairing</p>
              <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by device name or group..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {/* Device Table / Cards */}
      {filteredDevices.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 shadow-sm">
          <Monitor className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-medium text-slate-900">No devices found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            {search || statusFilter !== "all"
              ? "No devices match your current filters. Try clearing search criteria."
              : "Get started by pairing your first Android display player."}
          </p>
          <div className="mt-5">
            <Link
              href="/devices/new"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Pair First Device
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Device</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Kiosk Enforcement</th>
                <th className="px-6 py-3.5">Storage</th>
                <th className="px-6 py-3.5">Last Seen</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredDevices.map((dev) => (
                <tr key={dev.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-slate-100 text-slate-600">
                        <Monitor className="h-4 w-4" />
                      </div>
                      <div>
                        <Link
                          href={`/devices/${dev.id}`}
                          className="font-medium text-indigo-600 hover:text-indigo-900 block"
                        >
                          {dev.name}
                        </Link>
                        <div className="flex items-center gap-2 mt-0.5">
                          {(() => {
                            const groupName = Array.isArray(dev.device_groups)
                              ? dev.device_groups[0]?.name
                              : dev.device_groups?.name;
                            return groupName ? (
                              <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                                {groupName}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">Ungrouped</span>
                            );
                          })()}
                          {dev.app_version && (
                            <span className="text-xs text-slate-400">v{dev.app_version}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    {isEnrolledDeviceStatus(dev.status) && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Active
                      </span>
                    )}
                    {dev.status === "pending" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                        <Clock className="h-3 w-3" />
                        Pending Claim
                      </span>
                    )}
                    {dev.status === "revoked" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200">
                        <AlertTriangle className="h-3 w-3" />
                        Revoked
                      </span>
                    )}
                  </td>

                  <td className="px-6 py-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        {dev.kiosk_active ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <Lock className="h-3.5 w-3.5" />
                            Locked (Kiosk Active)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <Unlock className="h-3.5 w-3.5" />
                            Unlocked
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        {dev.kiosk_capability === "device_owner"
                          ? "Device Owner (Full Lock)"
                          : dev.kiosk_capability === "lock_task"
                          ? "Pinned Lock Task"
                          : "Unprovisioned"}
                      </p>
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                      {formatBytes(dev.storage_free_bytes)}
                    </div>
                  </td>

                  <td className="px-6 py-4 text-xs text-slate-500">
                    {formatLastSeen(dev.last_seen_at)}
                  </td>

                  <td className="px-6 py-4 text-right">
                    <Link
                      href={`/devices/${dev.id}`}
                      className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                    >
                      Manage
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
