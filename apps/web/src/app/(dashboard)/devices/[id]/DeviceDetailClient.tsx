"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Monitor,
  Lock,
  Unlock,
  Radio,
  Clock,
  HardDrive,
  RefreshCw,
  Power,
  Play,
  Pause,
  Trash2,
  Key,
  ShieldAlert,
  Send,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Copy,
  Check,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  sendDeviceCommand,
  revokeDevice,
  deleteDevice,
  getEmergencyRecoveryCode,
  generateNewPairingCode,
} from "@/app/devices/actions";
import { isEnrolledDeviceStatus } from "@/lib/device/status";

interface DeviceDetailProps {
  device: any;
  commands: any[];
  events: any[];
}

export default function DeviceDetailClient({
  device,
  commands: initialCommands,
  events: initialEvents,
}: DeviceDetailProps) {
  const router = useRouter();
  const [commands, setCommands] = useState(initialCommands);
  const [events] = useState(initialEvents);

  const [isSendingCommand, setIsSendingCommand] = useState(false);
  const [commandFeedback, setCommandFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Recovery code modal
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [recoveryData, setRecoveryData] = useState<{
    current_counter: number;
    code_current: string;
    code_next: string;
  } | null>(null);
  const [isLoadingRecovery, setIsLoadingRecovery] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Pairing code modal for re-enrollment
  const [newPairingCode, setNewPairingCode] = useState<string | null>(null);

  const formatBytes = (bytes?: number | null) => {
    if (!bytes) return "Unknown";
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  const handleSendCommand = async (type: string, payload: Record<string, unknown> = {}) => {
    setIsSendingCommand(true);
    setCommandFeedback(null);

    const res = await sendDeviceCommand(device.id, type, payload);
    setIsSendingCommand(false);

    if (res.error) {
      setCommandFeedback({ text: `Error: ${res.error}`, isError: true });
    } else if (res.command) {
      setCommands([res.command, ...commands]);
      setCommandFeedback({ text: `Command "${type}" queued successfully.`, isError: false });
      setTimeout(() => setCommandFeedback(null), 4000);
    }
  };

  const handleFetchRecoveryCode = async () => {
    setIsLoadingRecovery(true);
    setShowRecoveryModal(true);
    const res = await getEmergencyRecoveryCode(device.id);
    setIsLoadingRecovery(false);

    if (res.success) {
      setRecoveryData({
        current_counter: Number(res.current_counter),
        code_current: res.code_current,
        code_next: res.code_next,
      });
    }
  };

  const handleRevoke = async () => {
    if (!confirm("Are you sure you want to revoke credentials for this device? It will stop communicating immediately.")) {
      return;
    }
    await revokeDevice(device.id);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!confirm("Permanently delete this device? This action cannot be undone.")) {
      return;
    }
    await deleteDevice(device.id);
    router.push("/devices");
  };

  const handleReEnroll = async () => {
    const res = await generateNewPairingCode(device.id);
    if (res.success && res.pairing_code) {
      setNewPairingCode(res.pairing_code);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <Link
          href="/devices"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 transition mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Devices
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
              <Monitor className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900">{device.name}</h1>
                {isEnrolledDeviceStatus(device.status) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Active
                  </span>
                )}
                {device.status === "pending" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
                    Pending Claim
                  </span>
                )}
                {device.status === "revoked" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
                    Revoked
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Device ID: <span className="font-mono">{device.id}</span>
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleSendCommand("sync_now")}
              disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync Now
            </button>

            <button
              onClick={handleFetchRecoveryCode}
              disabled={device.status === "pending"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <Key className="h-3.5 w-3.5 text-amber-600" />
              Emergency Recovery Code
            </button>

            <button
              onClick={handleRevoke}
              disabled={device.status === "revoked"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 shadow-sm hover:bg-rose-50 disabled:opacity-50"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Revoke
            </button>

            <button
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {commandFeedback && (
        <div
          className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
            commandFeedback.isError
              ? "bg-red-50 border border-red-200 text-red-800"
              : "bg-emerald-50 border border-emerald-200 text-emerald-800"
          }`}
        >
          {commandFeedback.isError ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          )}
          {commandFeedback.text}
        </div>
      )}

      {/* Re-enrollment code alert if generated */}
      {newPairingCode && (
        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-bold text-indigo-600 tracking-wider">
                New Pairing Code (Valid for 15 mins)
              </p>
              <p className="text-3xl font-mono font-black tracking-widest text-indigo-700 mt-1">
                {newPairingCode}
              </p>
            </div>
            <button
              onClick={() => setNewPairingCode(null)}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Telemetry & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Device Info & OS Status */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Hardware & OS Telemetry
            </h2>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Kiosk Enforcement</span>
                <span className="font-medium text-slate-900">
                  {device.kiosk_active ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Unlock className="h-3 w-3" /> Unlocked
                    </span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">OS Capability</span>
                <span className="font-medium text-slate-900">
                  {device.kiosk_capability === "device_owner"
                    ? "Device Owner (Full Lock)"
                    : device.kiosk_capability === "lock_task"
                    ? "Lock Task Pinned"
                    : "Unprovisioned"}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">App Version</span>
                <span className="font-medium text-slate-900">{device.app_version || "Unknown"}</span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Free Disk Space</span>
                <span className="font-medium text-slate-900">{formatBytes(device.storage_free_bytes)}</span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Last Heartbeat</span>
                <span className="font-medium text-slate-900">
                  {device.last_seen_at ? new Date(device.last_seen_at).toLocaleString() : "Never"}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Last Manifest Sync</span>
                <span className="font-medium text-slate-900">
                  {device.last_sync_at ? new Date(device.last_sync_at).toLocaleString() : "Never"}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Manifest ETag</span>
                <span className="font-mono text-slate-600 truncate max-w-[140px]">
                  {device.last_manifest_etag || "None"}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500">Assigned Group</span>
                <span className="font-medium text-slate-900">
                  {device.device_groups?.name || "Ungrouped"}
                </span>
              </div>
            </div>

            {device.status === "pending" && (
              <div className="pt-2">
                <button
                  onClick={handleReEnroll}
                  className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
                >
                  Generate New Pairing Code
                </button>
              </div>
            )}
          </div>

          {/* Quick Remote Commands Box */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Remote Control Commands
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => handleSendCommand("pause")}
                disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
                className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>

              <button
                onClick={() => handleSendCommand("resume")}
                disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
                className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </button>

              <button
                onClick={() => handleSendCommand("enter_kiosk")}
                disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
                className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                <Lock className="h-3.5 w-3.5 text-emerald-600" />
                Lock Kiosk
              </button>

              <button
                onClick={() => handleSendCommand("exit_kiosk")}
                disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
                className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                <Unlock className="h-3.5 w-3.5 text-amber-600" />
                Unlock Kiosk
              </button>

              <button
                onClick={() => handleSendCommand("clear_cache")}
                disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
                className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5 text-slate-500" />
                Clear Cache
              </button>

              <button
                onClick={() => handleSendCommand("reboot")}
                disabled={isSendingCommand || !isEnrolledDeviceStatus(device.status)}
                className="p-2.5 rounded-lg border border-rose-200 hover:bg-rose-50 flex items-center justify-center gap-1.5 font-medium text-rose-700 disabled:opacity-40"
              >
                <Power className="h-3.5 w-3.5 text-rose-600" />
                Reboot Screen
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Commands & Events History */}
        <div className="lg:col-span-2 space-y-6">
          {/* Commands History */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Command Dispatch Log
            </h2>

            {commands.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No commands dispatched yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-semibold">
                    <tr>
                      <th className="px-3 py-2">Command</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Created</th>
                      <th className="px-3 py-2">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {commands.map((cmd) => (
                      <tr key={cmd.id}>
                        <td className="px-3 py-2.5 font-mono font-medium text-slate-800">
                          {cmd.type}
                        </td>
                        <td className="px-3 py-2.5">
                          {cmd.status === "succeeded" && (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                              <CheckCircle2 className="h-3 w-3" /> Succeeded
                            </span>
                          )}
                          {cmd.status === "failed" && (
                            <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                              <XCircle className="h-3 w-3" /> Failed
                            </span>
                          )}
                          {cmd.status === "delivered" && (
                            <span className="inline-flex items-center gap-1 text-blue-600 font-medium">
                              <Radio className="h-3 w-3" /> Delivered
                            </span>
                          )}
                          {cmd.status === "pending" && (
                            <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                              <Clock className="h-3 w-3" /> Pending
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {new Date(cmd.created_at).toLocaleTimeString()}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 truncate max-w-[150px]">
                          {cmd.result_message || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Telemetry & Lifecycle Events */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Recent Device Events
            </h2>

            {events.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No telemetry events logged yet.</p>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-lg border border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{ev.kind}</span>
                      <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                        {JSON.stringify(ev.payload)}
                      </p>
                    </div>
                    <span className="text-slate-400 text-[11px] whitespace-nowrap ml-4">
                      {new Date(ev.occurred_at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Emergency Recovery Modal */}
      {showRecoveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600">
                <Key className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Emergency Recovery Code</h3>
                <p className="text-xs text-slate-500">
                  Allows physical unlocking when network or PIN is unavailable.
                </p>
              </div>
            </div>

            {isLoadingRecovery ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                <p className="text-xs text-slate-500">Deriving cryptographic key...</p>
              </div>
            ) : recoveryData ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-900 text-white text-center">
                  <p className="text-xs uppercase text-slate-400 font-medium tracking-wider">
                    Current Valid Code (Counter #{recoveryData.current_counter})
                  </p>
                  <p className="text-4xl font-mono font-black tracking-widest text-amber-400 mt-2">
                    {recoveryData.code_current.slice(0, 4)} {recoveryData.code_current.slice(4)}
                  </p>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(recoveryData.code_current);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 2000);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded bg-slate-800 text-xs text-slate-300 hover:bg-slate-700"
                  >
                    {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedCode ? "Copied" : "Copy Code"}
                  </button>
                </div>

                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                  <p className="font-semibold flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Security Notice
                  </p>
                  <p>
                    Read this 8-digit code to the technician on-site. Once entered on the device,
                    the counter advances and this code will become immediately invalid.
                  </p>
                </div>

                <div className="text-xs text-slate-500 flex justify-between px-1">
                  <span>Next window code:</span>
                  <span className="font-mono font-medium text-slate-700">{recoveryData.code_next}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-rose-600">Failed to derive recovery code.</p>
            )}

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowRecoveryModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
