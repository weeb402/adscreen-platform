"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Shield,
  Monitor,
  Smartphone,
  Users,
  Play,
  Pause,
  RefreshCw,
  Camera,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  Plus,
  LogOut,
  Building2,
  X,
  Loader2,
  KeyRound,
  Download,
  Trash2,
  FileText,
  Clock,
  HardDrive,
  Copy,
  Check,
  Ban,
  RotateCcw,
  Square,
} from "lucide-react";
import {
  createClientAccount,
  resetClientPassword,
  toggleClientStatus,
  deleteClientAccount,
  updateClientPlan,
  signOut,
} from "@/app/auth/actions";
import { sendDeviceCommand } from "@/app/devices/actions";
import { ClientOrganization, StandeeDevice, AuditEvent } from "@/lib/types/saas";
import { ProofOfPlayCard } from "@/components/analytics/ProofOfPlayCard";
import { DeviceConnectivityBadges } from "@/components/device/DeviceConnectivityBadges";

interface AdminPortalProps {
  metrics: {
    totalClients: number;
    totalDevices: number;
    onlineCount: number;
    offlineCount: number;
    runningAdsCount: number;
    totalStorageMb: number;
  };
  initialClients: ClientOrganization[];
  initialScreens: StandeeDevice[];
  initialAuditLogs: AuditEvent[];
  adminEmail: string;
}

export function AdminPortalDashboard({
  metrics,
  initialClients = [],
  initialScreens = [],
  initialAuditLogs = [],
  adminEmail,
}: AdminPortalProps) {
  const [clients, setClients] = useState<ClientOrganization[]>(initialClients);
  const [screens, setScreens] = useState<StandeeDevice[]>(initialScreens);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(initialAuditLogs);
  const [activeTab, setActiveTab] = useState<"clients" | "screens" | "analytics" | "audit">("clients");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Create Client Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [clientOrgName, setClientOrgName] = useState("");
  const [clientContactName, setClientContactName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPassword, setClientPassword] = useState("");
  const [clientPlan, setClientPlan] = useState<"starter" | "standard" | "enterprise">("standard");
  const [clientScreenLimit, setClientScreenLimit] = useState(5);
  const [clientStorageLimit, setClientStorageLimit] = useState(5120);
  const [clientExpiryDays, setClientExpiryDays] = useState(365);
  const [clientNotes, setClientNotes] = useState("");
  const [creatingClient, setCreatingClient] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Plan / Quota Modal State
  const [planTarget, setPlanTarget] = useState<ClientOrganization | null>(null);
  const [editPlan, setEditPlan] = useState<
    "starter" | "standard" | "enterprise" | "custom"
  >("standard");
  const [editPlanStatus, setEditPlanStatus] = useState<
    "active" | "trialing" | "past_due" | "suspended"
  >("active");
  const [editScreenLimit, setEditScreenLimit] = useState(5);
  const [editStorageLimitMb, setEditStorageLimitMb] = useState(5120);
  const [editExpiryDate, setEditExpiryDate] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);

  // New Credentials Display Modal
  const [createdCredentials, setCreatedCredentials] = useState<{
    email: string;
    password: string;
    orgName: string;
    plan: string;
    screenLimit: number;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Reset Password Modal
  const [resetTargetEmail, setResetTargetEmail] = useState<string | null>(null);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [newlyResetPassword, setNewlyResetPassword] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const copyToClipboard = (text: string, keyName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Create Client Form Submit
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreatingClient(true);

    const formData = new FormData();
    formData.set("name", clientContactName.trim());
    formData.set("orgName", clientOrgName.trim());
    formData.set("email", clientEmail.trim().toLowerCase());
    if (clientPassword.trim()) {
      formData.set("password", clientPassword.trim());
    }
    formData.set("plan", clientPlan);
    formData.set("screenLimit", clientScreenLimit.toString());
    formData.set("storageLimitMb", clientStorageLimit.toString());
    formData.set("expiryDays", clientExpiryDays.toString());
    formData.set("notes", clientNotes.trim());

    const res = await createClientAccount(formData);
    setCreatingClient(false);

    if (res?.error) {
      setCreateError(res.error);
      return;
    }

    if (res?.credentials) {
      setCreatedCredentials(res.credentials);
      // Append new client to state
      const newOrg: ClientOrganization = {
        id: `org-${Date.now()}`,
        name: clientOrgName.trim(),
        slug: clientOrgName.trim().toLowerCase().replace(/\s+/g, "-"),
        contact_name: clientContactName.trim(),
        contact_email: clientEmail.trim().toLowerCase(),
        plan: clientPlan,
        plan_status: "active",
        screen_limit: clientScreenLimit,
        storage_limit_mb: clientStorageLimit,
        max_storage_bytes: clientStorageLimit * 1024 * 1024,
        status: "active",
        plan_expiry_date: res.credentials.expiryDate,
        notes: clientNotes.trim(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setClients((prev) => [newOrg, ...prev]);

      // Reset form
      setShowCreateModal(false);
      setClientOrgName("");
      setClientContactName("");
      setClientEmail("");
      setClientPassword("");
      setClientNotes("");
      showToast(`Client "${newOrg.name}" successfully provisioned!`);
    }
  };

  // Open Edit Plan modal with the authoritative DB-backed values.
  const handleOpenPlanModal = (client: ClientOrganization) => {
    setPlanTarget(client);
    setEditPlan(client.plan);
    setEditPlanStatus(client.plan_status || (client.status === "suspended" ? "suspended" : "active"));
    setEditScreenLimit(client.screen_limit);
    setEditStorageLimitMb(
      client.max_storage_bytes
        ? Math.round(client.max_storage_bytes / (1024 * 1024))
        : client.storage_limit_mb
    );
    const expiry = client.plan_expiry_date
      ? new Date(client.plan_expiry_date)
      : null;
    setEditExpiryDate(
      expiry && !Number.isNaN(expiry.getTime())
        ? expiry.toISOString().slice(0, 10)
        : ""
    );
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTarget) return;
    setSavingPlan(true);

    const formData = new FormData();
    formData.set("orgId", planTarget.id);
    formData.set("plan", editPlan);
    formData.set("plan_status", editPlanStatus);
    formData.set("screenLimit", editScreenLimit.toString());
    formData.set("storageLimitMb", editStorageLimitMb.toString());
    if (editExpiryDate) formData.set("planExpiryDate", editExpiryDate);

    const res = await updateClientPlan(formData);
    setSavingPlan(false);

    if (!res || "error" in res) {
      showToast(`Error: ${res?.error || "Failed to update plan."}`);
      return;
    }

    setClients((prev) =>
      prev.map((client) =>
        client.id === planTarget.id
          ? {
              ...client,
              plan: res.plan,
              plan_status: res.plan_status,
              screen_limit: res.screen_limit,
              storage_limit_mb: res.storage_limit_mb,
              max_storage_bytes: res.max_storage_bytes,
              plan_expiry_date:
                res.plan_expiry_date || client.plan_expiry_date,
              status:
                res.plan_status === "suspended" ? "suspended" : "active",
            }
          : client
      )
    );
    setPlanTarget(null);
    showToast(`Plan updated for "${planTarget.name}".`);
  };

  // Reset Password Action
  const handleResetPassword = async (email: string) => {
    setResetTargetEmail(email);
    setResettingPassword(true);
    setNewlyResetPassword(null);

    const res = await resetClientPassword(email);
    setResettingPassword(false);

    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else if (res?.newPassword) {
      setNewlyResetPassword(res.newPassword);
      showToast("Password reset successfully!");
    }
  };

  // Toggle Client Status (Suspend / Reactivate)
  const handleToggleStatus = async (client: ClientOrganization) => {
    const nextStatus = client.status === "active" ? "suspended" : "active";
    const confirmMsg =
      nextStatus === "suspended"
        ? `Are you sure you want to suspend "${client.name}"? This will immediately pause ads on all their screens and block login.`
        : `Reactivate "${client.name}" account?`;

    if (!window.confirm(confirmMsg)) return;

    const res = await toggleClientStatus(client.contact_email || client.name, nextStatus);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      setClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, status: nextStatus } : c))
      );
      showToast(`Client "${client.name}" is now ${nextStatus}.`);
    }
  };

  // Delete Client
  const handleDeleteClient = async (client: ClientOrganization) => {
    if (!window.confirm(`PERMANENT ACTION: Delete client "${client.name}" and all associated screens/media? This cannot be undone.`)) {
      return;
    }

    const res = await deleteClientAccount(client.contact_email || client.name);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      setClients((prev) => prev.filter((c) => c.id !== client.id));
      setScreens((prev) => prev.filter((s) => s.org_id !== client.id));
      showToast(`Client "${client.name}" account deleted.`);
    }
  };

  // Remote Screen Playback / Kiosk Commands
  const handleDeviceAction = async (deviceId: string, actionType: string, deviceName: string) => {
    showToast(`Sending ${actionType} to "${deviceName}"...`);

    const previousScreens = screens;

    // Optimistic UI updates
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id === deviceId) {
          if (actionType === "resume") return { ...s, paused: false, kiosk_active: true, state: "playing" };
          if (actionType === "pause") return { ...s, paused: true, state: "paused" };
          if (actionType === "exit_kiosk") return { ...s, kiosk_active: false, paused: false, state: "idle" };
          if (actionType === "enter_kiosk") return { ...s, kiosk_active: true, paused: false, state: "playing" };
        }
        return s;
      })
    );

    try {
      const res = await sendDeviceCommand(deviceId, actionType);
      if (res?.error) {
        setScreens(previousScreens);
        showToast(`Error: ${res.error}`);
      } else {
        showToast(`Command "${actionType}" dispatched to "${deviceName}".`);
      }
    } catch (err) {
      setScreens(previousScreens);
      showToast(`Error: ${err instanceof Error ? err.message : "Command failed."}`);
    }
  };

  // Export Audit Logs to CSV
  const handleExportAuditCsv = () => {
    if (auditLogs.length === 0) {
      showToast("No audit logs to export.");
      return;
    }

    const headers = ["ID", "Timestamp", "Actor Role", "Action", "Entity Type", "IP Address", "Metadata"];
    const rows = auditLogs.map((log) => [
      log.id,
      log.created_at,
      log.actor_email,
      log.action,
      log.entity_type,
      log.ip_address || "N/A",
      JSON.stringify(log.metadata || {}).replace(/"/g, '""'),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.map((field) => `"${field}"`).join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `adscreen_audit_log_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Audit log CSV exported successfully.");
  };

  // Filtered views
  const filteredClients = clients.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.contact_name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.contact_email || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredScreens = screens.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.client_name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.platform.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  return (
    <div className="min-h-screen bg-neutral-950 text-white font-sans">
      {/* Top Brand Banner */}
      <header className="border-b border-neutral-800 bg-neutral-900/90 backdrop-blur sticky top-0 z-30 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center shadow-lg shadow-red-600/30">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-headline font-black text-xl tracking-tight uppercase">
                  Super Admin Console
                </h1>
              </div>
              <p className="text-xs text-neutral-400">
                Commercial Digital Signage SaaS Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/player"
              target="_blank"
              className="text-xs font-bold bg-neutral-800 hover:bg-neutral-700 text-white px-3.5 py-1.5 rounded-xl transition flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 text-red-500 fill-red-500" />
              <span>Launch Standee App</span>
            </Link>

            <button
              type="button"
              onClick={() => signOut()}
              className="text-xs font-bold text-neutral-400 hover:text-white px-3 py-1.5 rounded-xl border border-neutral-800 hover:bg-neutral-800 transition flex items-center gap-1.5 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-neutral-800 border border-neutral-700 text-white text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-green-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Real Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Commercial Clients</span>
              <Users className="w-4 h-4 text-red-500" />
            </div>
            <div className="text-3xl font-headline font-black text-white">{metrics.totalClients}</div>
            <p className="text-xs text-neutral-500 mt-1">Real paying organizations</p>
          </div>

          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Total Standee Screens</span>
              <Monitor className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-3xl font-headline font-black text-white">{metrics.totalDevices}</div>
            <p className="text-xs text-neutral-500 mt-1">Paired Windows &amp; Android hardware</p>
          </div>

          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Screens Online Now</span>
              <Play className="w-4 h-4 text-green-400 fill-green-400" />
            </div>
            <div className="text-3xl font-headline font-black text-green-400">
              {metrics.onlineCount} <span className="text-xs font-normal text-neutral-400">/ {metrics.totalDevices}</span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              {metrics.runningAdsCount} actively looping ads
            </p>
          </div>

          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Media Stored</span>
              <HardDrive className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-3xl font-headline font-black text-white">{metrics.totalStorageMb} MB</div>
            <p className="text-xs text-neutral-500 mt-1">High-res original files in cloud</p>
          </div>
        </div>

        {/* Tabs and Global Action Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-1.5 p-1 bg-neutral-900 border border-neutral-800 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("clients")}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                activeTab === "clients"
                  ? "bg-red-600 text-white shadow-md shadow-red-600/30"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Clients &amp; Subscriptions ({clients.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("screens")}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                activeTab === "screens"
                  ? "bg-red-600 text-white shadow-md shadow-red-600/30"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              All Standee Screens ({screens.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                activeTab === "analytics"
                  ? "bg-red-600 text-white shadow-md shadow-red-600/30"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Network Proof-of-Play
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("audit")}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                activeTab === "audit"
                  ? "bg-red-600 text-white shadow-md shadow-red-600/30"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Security Audit Log ({auditLogs.length})
            </button>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500"
              />
            </div>

            {activeTab === "clients" && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition shadow-md shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Client</span>
              </button>
            )}

            {activeTab === "audit" && (
              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold transition shadow-sm border border-neutral-700 shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* TAB 1: CLIENTS TABLE */}
        {activeTab === "clients" && (
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
            {clients.length === 0 ? (
              <div className="text-center py-16 px-4">
                <Building2 className="w-12 h-12 text-neutral-600 mx-auto mb-3" />
                <h3 className="text-base font-bold text-white mb-1">No Commercial Clients Yet</h3>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto mb-6">
                  No client records yet. Click below to provision your first paying client account and license quota.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold shadow-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Client</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950/70 text-neutral-400 border-b border-neutral-800 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-5">Client / Organization</th>
                      <th className="py-3.5 px-5">Plan</th>
                      <th className="py-3.5 px-5">Screens Used / Limit</th>
                      <th className="py-3.5 px-5">Status</th>
                      <th className="py-3.5 px-5">Plan Expiry</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 text-neutral-200">
                    {filteredClients.map((c) => {
                      const clientScreens = screens.filter((s) => s.org_id === c.id);
                      return (
                        <tr key={c.id} className="hover:bg-neutral-800/40 transition">
                          <td className="py-4 px-5">
                            <div className="font-bold text-white text-sm">{c.name}</div>
                            <div className="text-[11px] text-neutral-400 font-mono">
                              Contact: {c.contact_name}
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <span className="capitalize px-2.5 py-1 rounded-md bg-neutral-800 border border-neutral-700 font-semibold text-neutral-200">
                              {c.plan}
                            </span>
                            {c.plan_status && c.plan_status !== "active" && (
                              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mt-1">
                                {c.plan_status.replace("_", " ")}
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-5 font-semibold text-white">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-800 border border-neutral-700">
                              <Monitor className="w-3.5 h-3.5 text-blue-400" />
                              <span>{clientScreens.length} / {c.screen_limit} Screens</span>
                            </span>
                            <div className="text-[10px] text-neutral-400 font-mono mt-1">
                              <HardDrive className="w-3 h-3 inline mr-1" />
                              {Math.round((c.storage_used_bytes || 0) / (1024 * 1024))} MB /{" "}
                              {c.storage_limit_mb} MB
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                c.status === "active"
                                  ? "bg-green-500/20 text-green-400 border border-green-500/30"
                                  : "bg-red-500/20 text-red-400 border border-red-500/30"
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-neutral-400 font-mono text-[11px]">
                            {new Date(c.plan_expiry_date).toLocaleDateString()}
                          </td>
                          <td className="py-4 px-5 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery(c.name);
                                setActiveTab("screens");
                              }}
                              className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-white rounded font-medium transition cursor-pointer"
                              title="View Screens"
                            >
                              Screens
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPlanModal(c)}
                              className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-blue-300 rounded font-medium transition cursor-pointer"
                              title="Edit Plan & Quotas"
                            >
                              Plan
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetPassword(c.contact_email || c.name)}
                              className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-amber-400 rounded font-medium transition cursor-pointer"
                              title="Reset Password"
                            >
                              Reset PW
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(c)}
                              className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                                c.status === "active"
                                  ? "bg-red-950/40 text-red-400 hover:bg-red-900/60 border border-red-800/40"
                                  : "bg-green-950/40 text-green-400 hover:bg-green-900/60 border border-green-800/40"
                              }`}
                              title={c.status === "active" ? "Suspend Client" : "Reactivate Client"}
                            >
                              {c.status === "active" ? "Suspend" : "Activate"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClient(c)}
                              className="p-1 text-neutral-500 hover:text-red-400 transition cursor-pointer inline-block align-middle"
                              title="Delete Client"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ALL SCREENS TABLE */}
        {activeTab === "screens" && (
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
            {screens.length === 0 ? (
              <div className="text-center py-16 px-4">
                <Monitor className="w-12 h-12 text-neutral-600 mx-auto mb-3" />
                <h3 className="text-base font-bold text-white mb-1">No Screens Paired Yet</h3>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  When a commercial client clicks &quot;Pair Standee&quot; in their portal and pairs a Windows or Android screen, it will appear here with live telemetry.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950/70 text-neutral-400 border-b border-neutral-800 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-5">Standee Name</th>
                      <th className="py-3.5 px-5">Client</th>
                      <th className="py-3.5 px-5">Platform &amp; Resolution</th>
                      <th className="py-3.5 px-5">Last Screen Preview</th>
                      <th className="py-3.5 px-5">State</th>
                      <th className="py-3.5 px-5">Connectivity</th>
                      <th className="py-3.5 px-5">Kiosk Lock</th>
                      <th className="py-3.5 px-5">Last Heartbeat</th>
                      <th className="py-3.5 px-5 text-right">Master Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 text-neutral-200">
                    {filteredScreens.map((d) => (
                      <tr key={d.id} className="hover:bg-neutral-800/40 transition">
                        <td className="py-4 px-5">
                          <div className="font-bold text-white text-sm">{d.name}</div>
                          <div className="text-[10px] text-neutral-500 font-mono">ID: {d.id}</div>
                        </td>
                        <td className="py-4 px-5 text-neutral-300 font-medium">{d.client_name}</td>
                        <td className="py-4 px-5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-800 border border-neutral-700 text-neutral-200">
                            {d.platform === "windows" ? (
                              <Monitor className="w-3.5 h-3.5 text-blue-400" />
                            ) : (
                              <Smartphone className="w-3.5 h-3.5 text-green-400" />
                            )}
                            <span>{d.platform} ({d.resolution})</span>
                          </span>
                        </td>
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-2">
                            {d.snapshot_url ? (
                              // Signed URL points at the private Supabase bucket.
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={d.snapshot_url}
                                alt={`Last screen preview for ${d.name}`}
                                className="h-12 w-20 rounded border border-neutral-700 bg-black object-cover"
                              />
                            ) : (
                              <div className="h-12 w-20 rounded border border-dashed border-neutral-700 bg-black" />
                            )}
                            <span className="text-[10px] leading-tight text-neutral-500">
                              {d.snapshot_captured_at
                                ? new Date(d.snapshot_captured_at).toLocaleString()
                                : "No preview yet"}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-bold text-[11px] ${
                              d.state === "playing"
                                ? "text-green-400 bg-green-950/40 border border-green-800/40"
                                : d.state === "paused"
                                ? "text-amber-400 bg-amber-950/40 border border-amber-800/40"
                                : "text-neutral-400 bg-neutral-800 border border-neutral-700"
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                d.state === "playing" ? "bg-green-400 animate-pulse" : "bg-neutral-500"
                              }`}
                            />
                            <span className="capitalize">{d.state}</span>
                          </span>
                        </td>
                        <td className="py-4 px-5 min-w-[320px]">
                          <DeviceConnectivityBadges device={d} compact />
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              d.kiosk_active
                                ? "bg-red-950/60 text-red-400 border border-red-800/40"
                                : "bg-amber-950/60 text-amber-400 border border-amber-800/40"
                            }`}
                          >
                            {d.kiosk_active ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                            <span>{d.kiosk_active ? "Touch Locked" : "Unlocked"}</span>
                          </span>
                        </td>
                        <td className="py-4 px-5 text-neutral-400 font-mono text-[11px]">
                          {d.last_seen_at ? new Date(d.last_seen_at).toLocaleTimeString() : "Never"}
                        </td>
                        <td className="py-4 px-5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleDeviceAction(d.id, d.paused ? "resume" : "pause", d.name)
                            }
                            className="p-1.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
                            title={d.paused ? "Resume Ad Loop" : "Pause Ad Loop"}
                          >
                            {d.paused ? <Play className="w-3.5 h-3.5 text-green-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeviceAction(d.id, d.kiosk_active ? "exit_kiosk" : "enter_kiosk", d.name)
                            }
                            className="p-1.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
                            title={d.kiosk_active ? "Unlock Screen Kiosk" : "Lock Screen Kiosk"}
                          >
                            {d.kiosk_active ? <Unlock className="w-3.5 h-3.5 text-green-400" /> : <Lock className="w-3.5 h-3.5 text-red-400" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeviceAction(d.id, "sync_now", d.name)}
                            className="p-1.5 rounded bg-neutral-800 border border-neutral-700 text-blue-400 hover:text-white transition cursor-pointer"
                            title="Force Sync Now"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeviceAction(d.id, "capture_snapshot", d.name)}
                            className="p-1.5 rounded bg-neutral-800 border border-neutral-700 text-emerald-400 hover:text-white transition cursor-pointer"
                            title="Capture Screen Preview"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: AUDIT LOG TAB */}
        {activeTab === "audit" && (
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
            {auditLogs.length === 0 ? (
              <div className="text-center py-16 px-4">
                <FileText className="w-12 h-12 text-neutral-600 mx-auto mb-3" />
                <h3 className="text-base font-bold text-white mb-1">Audit Log Is Clean</h3>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  Every login, screen lock/unlock, ad upload, playback start/stop, and client action is permanently logged here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-neutral-950/70 text-neutral-400 border-b border-neutral-800 font-bold uppercase tracking-wider font-sans">
                    <tr>
                      <th className="py-3.5 px-5">Timestamp</th>
                      <th className="py-3.5 px-5">Action</th>
                      <th className="py-3.5 px-5">Entity</th>
                      <th className="py-3.5 px-5">Actor</th>
                      <th className="py-3.5 px-5">IP Address</th>
                      <th className="py-3.5 px-5">Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 text-neutral-300">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-neutral-800/40 transition">
                        <td className="py-3 px-5 text-neutral-400 whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-5 font-bold text-white">
                          <span className="px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-neutral-400 uppercase">{log.entity_type}</td>
                        <td className="py-3 px-5 text-neutral-200">{log.actor_email}</td>
                        <td className="py-3 px-5 text-neutral-500">{log.ip_address || "N/A"}</td>
                        <td className="py-3 px-5 text-neutral-500 truncate max-w-xs">
                          {JSON.stringify(log.metadata || {})}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: NETWORK PROOF-OF-PLAY */}
        {activeTab === "analytics" && (
          <ProofOfPlayCard
            endpoint="/api/admin/analytics"
            title="Network Proof-of-Play & Ad Runtime Summary"
            screens={screens.map((screen) => ({ id: screen.id, name: screen.name }))}
          />
        )}

      </main>

      {/* CREATE NEW CLIENT ACCOUNT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="absolute top-5 right-5 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <div className="w-9 h-9 rounded-xl bg-red-600 flex items-center justify-center text-white">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-headline font-black text-xl uppercase tracking-tight text-white">
                  Create Commercial Client
                </h3>
                <p className="text-xs text-neutral-400">
                  Provision a real client organization account with screen limits and cloud storage.
                </p>
              </div>
            </div>

            {createError && (
              <div className="mt-4 p-3 rounded-xl bg-red-950/60 border border-red-800 text-xs text-red-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateClient} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  Business / Organization Name *
                </label>
                <input
                  type="text"
                  required
                  value={clientOrgName}
                  onChange={(e) => setClientOrgName(e.target.value)}
                  placeholder="e.g. Apex Luxury Retail"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  Contact Person Name *
                </label>
                <input
                  type="text"
                  required
                  value={clientContactName}
                  onChange={(e) => setClientContactName(e.target.value)}
                  placeholder="e.g. Kunal Verma"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Client Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="Enter client email address"
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-xs text-white font-mono placeholder-neutral-500 focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Password (Optional: Auto-generated if blank)
                  </label>
                  <input
                    type="password"
                    value={clientPassword}
                    onChange={(e) => setClientPassword(e.target.value)}
                    placeholder="Auto-generate"
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-xs text-white font-mono placeholder-neutral-500 focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Plan
                  </label>
                  <select
                    value={clientPlan}
                    onChange={(e) => setClientPlan(e.target.value as any)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                  >
                    <option value="starter">Starter</option>
                    <option value="standard">Standard</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Screen Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={clientScreenLimit}
                    onChange={(e) => setClientScreenLimit(parseInt(e.target.value) || 1)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    License (Days)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={1825}
                    value={clientExpiryDays}
                    onChange={(e) => setClientExpiryDays(parseInt(e.target.value) || 365)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-bold text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingClient}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold shadow-md disabled:opacity-60 cursor-pointer"
                >
                  {creatingClient && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{creatingClient ? "Provisioning..." : "Create Client Account"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREDENTIALS GENERATED ONCE MODAL */}
      {createdCredentials && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative">
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="absolute top-5 right-5 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-green-950/60 border border-green-800/60 text-green-400 flex items-center justify-center mb-4">
              <Check className="w-6 h-6" />
            </div>

            <h3 className="font-headline font-black text-xl uppercase tracking-tight text-white mb-1">
              Client Account Created!
            </h3>
            <p className="text-xs text-neutral-400 mb-6">
              Copy these enrollment credentials and share them with the client. For security, passwords are encrypted and never shown again.
            </p>

            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3 font-mono text-xs">
              <div>
                <span className="text-neutral-500 text-[10px] uppercase block">Client Login Portal</span>
                <span className="text-white">http://localhost:3000/login</span>
              </div>
              <div>
                <span className="text-neutral-500 text-[10px] uppercase block">Email</span>
                <span className="text-white font-bold">{createdCredentials.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-neutral-500 text-[10px] uppercase block">Password</span>
                  <span className="text-amber-400 font-bold">{createdCredentials.password}</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(createdCredentials.password, "pass")}
                  className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-[11px] font-sans flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === "pass" ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === "pass" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div>
                <span className="text-neutral-500 text-[10px] uppercase block">Allowed Screens</span>
                <span className="text-white">{createdCredentials.screenLimit} Screens</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PLAN / QUOTA MODAL */}
      {planTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setPlanTarget(null)}
              className="absolute top-5 right-5 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-2xl bg-blue-950/60 border border-blue-800/60 text-blue-400 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-headline font-black text-xl uppercase tracking-tight text-white">
                  Edit Plan &amp; Quotas
                </h3>
                <p className="text-xs text-neutral-400">
                  {planTarget.name} &middot; {planTarget.contact_email}
                </p>
              </div>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Plan
                  </label>
                  <select
                    value={editPlan}
                    onChange={(e) =>
                      setEditPlan(
                        e.target.value as
                          | "starter"
                          | "standard"
                          | "enterprise"
                          | "custom"
                      )
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                  >
                    <option value="starter">Starter</option>
                    <option value="standard">Standard</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Plan Status
                  </label>
                  <select
                    value={editPlanStatus}
                    onChange={(e) =>
                      setEditPlanStatus(
                        e.target.value as
                          | "active"
                          | "trialing"
                          | "past_due"
                          | "suspended"
                      )
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                  >
                    <option value="active">Active</option>
                    <option value="trialing">Trialing</option>
                    <option value="past_due">Past Due</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Max Screens
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editScreenLimit}
                    onChange={(e) =>
                      setEditScreenLimit(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Storage Limit (MB)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editStorageLimitMb}
                    onChange={(e) =>
                      setEditStorageLimitMb(
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  Plan Expiry Date
                </label>
                <input
                  type="date"
                  value={editExpiryDate}
                  onChange={(e) => setEditExpiryDate(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                />
                <p className="text-[10px] text-neutral-500 mt-1">
                  Leave unchanged to keep the current expiry. The expiry date is
                  shown in the client Plan &amp; Usage panel.
                </p>
              </div>

              {editPlanStatus === "suspended" && (
                <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/50 text-[11px] text-amber-300">
                  Suspending disables pairing, uploads, and playback controls
                  for this organization.
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPlanTarget(null)}
                  className="px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="px-6 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  {savingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PASSWORD RESET RESULT MODAL */}
      {newlyResetPassword && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative">
            <button
              type="button"
              onClick={() => setNewlyResetPassword(null)}
              className="absolute top-5 right-5 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-950/60 border border-amber-800/60 text-amber-400 flex items-center justify-center mb-4">
              <KeyRound className="w-6 h-6" />
            </div>

            <h3 className="font-headline font-black text-xl uppercase tracking-tight text-white mb-1">
              New Password Generated
            </h3>
            <p className="text-xs text-neutral-400 mb-6">
              Password for <strong>{resetTargetEmail}</strong> has been updated.
            </p>

            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 flex items-center justify-between font-mono text-xs">
              <span className="text-amber-400 font-bold">{newlyResetPassword}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(newlyResetPassword, "resetpass")}
                className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-[11px] font-sans flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === "resetpass" ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedKey === "resetpass" ? "Copied" : "Copy"}</span>
              </button>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setNewlyResetPassword(null)}
                className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold cursor-pointer"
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
