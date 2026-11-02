"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Terminal,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Radio,
  Monitor,
  Search,
  Filter,
} from "lucide-react";

interface CommandItem {
  id: string;
  device_id: string;
  type: string;
  status: string;
  created_at: string;
  delivered_at?: string | null;
  acked_at?: string | null;
  result_message?: string | null;
  devices?: any;
}

export default function CommandCenterClient({ initialCommands }: { initialCommands: CommandItem[] }) {
  const [commands] = useState<CommandItem[]>(initialCommands);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filtered = commands.filter((cmd) => {
    const devName = (Array.isArray(cmd.devices) ? cmd.devices[0]?.name : cmd.devices?.name) || "";
    const matchesSearch =
      devName.toLowerCase().includes(search.toLowerCase()) ||
      cmd.type.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || cmd.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Remote Commands & Auditing</h1>
          <p className="text-sm text-slate-500">
            Network-wide remote execution status, command queue tracking, and real-time acknowledgments.
          </p>
        </div>
        <Link
          href="/devices"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 transition"
        >
          <Monitor className="h-4 w-4" />
          Manage Devices
        </Link>
      </div>

      {/* Filter / Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by device name or command type..."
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
          <option value="pending">Pending</option>
          <option value="delivered">Delivered</option>
          <option value="succeeded">Succeeded</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 shadow-sm">
          <Terminal className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-medium text-slate-900">No remote commands logged</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            Commands dispatched to your Android screens (such as sync, clear cache, or kiosk toggle) will be logged here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Target Display</th>
                <th className="px-6 py-3.5">Command Type</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Dispatched</th>
                <th className="px-6 py-3.5">Acknowledged</th>
                <th className="px-6 py-3.5">Result / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((cmd) => {
                const devName =
                  (Array.isArray(cmd.devices) ? cmd.devices[0]?.name : cmd.devices?.name) ||
                  cmd.device_id.slice(0, 8);

                return (
                  <tr key={cmd.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <Link
                        href={`/devices/${cmd.device_id}`}
                        className="font-medium text-indigo-600 hover:text-indigo-900 flex items-center gap-2"
                      >
                        <Monitor className="h-3.5 w-3.5 text-slate-400" />
                        {devName}
                      </Link>
                    </td>

                    <td className="px-6 py-4 font-mono text-xs font-semibold text-slate-800">
                      {cmd.type}
                    </td>

                    <td className="px-6 py-4">
                      {cmd.status === "succeeded" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          Succeeded
                        </span>
                      )}
                      {cmd.status === "failed" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200">
                          <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          Failed
                        </span>
                      )}
                      {cmd.status === "delivered" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200">
                          <Radio className="h-3.5 w-3.5 text-blue-500" />
                          Delivered
                        </span>
                      )}
                      {cmd.status === "pending" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                          <Clock className="h-3.5 w-3.5 text-amber-500" />
                          Pending
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-xs text-slate-500">
                      {new Date(cmd.created_at).toLocaleString()}
                    </td>

                    <td className="px-6 py-4 text-xs text-slate-500">
                      {cmd.acked_at ? new Date(cmd.acked_at).toLocaleTimeString() : "—"}
                    </td>

                    <td className="px-6 py-4 text-xs text-slate-600 truncate max-w-[200px]">
                      {cmd.result_message || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
