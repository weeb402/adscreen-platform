"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import {
  generatePairingCodeAction,
  deleteClientMediaAction,
  updateMediaDurationAction,
  controlClientPlaybackAction,
} from "@/app/client/actions";
import {
  Monitor,
  Smartphone,
  Upload,
  Play,
  Pause,
  Trash2,
  Lock,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  LogOut,
  Building2,
  AlertTriangle,
  X,
  Loader2,
  Square,
  Clock,
  ShieldAlert,
  HardDrive,
  CreditCard,
  Unlink,
} from "lucide-react";
import { ClientOrganization, StandeeDevice, MediaItem } from "@/lib/types/saas";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
]);
const EXTENSION_MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
};

function resolveUploadMime(file: File): string {
  const declared = file.type.trim().toLowerCase();
  if (declared) return declared;
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  return EXTENSION_MIME_TYPES[extension] || "";
}

function validateUploadFile(file: File): string {
  const mime = resolveUploadMime(file);
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(mime)) {
    throw new Error(
      `${file.name}: unsupported file type. Allowed formats: JPG, PNG, WebP, MP4.`
    );
  }
  if (file.size <= 0) {
    throw new Error(`${file.name}: the file is empty.`);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `${file.name}: file is too large. Maximum allowed size is ${Math.round(
        MAX_UPLOAD_BYTES / (1024 * 1024)
      )} MB.`
    );
  }
  return mime;
}

async function readJsonResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail =
      (data as { error?: string; message?: string }).error ||
      (data as { message?: string }).message ||
      `Request failed with status ${response.status}.`;
    throw new Error(detail);
  }
  return data as T;
}

function uploadToSignedUrl(
  file: File,
  uploadUrl: string,
  contentType: string,
  onProgress: (ratio: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.timeout = 15 * 60 * 1000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(1, event.loaded / event.total));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
        return;
      }

      let detail = xhr.responseText?.slice(0, 500) || xhr.statusText;
      try {
        const parsed = JSON.parse(xhr.responseText);
        detail = parsed.message || parsed.error || detail;
      } catch {
        // Keep the raw response text.
      }
      reject(new Error(`Storage upload failed (${xhr.status}): ${detail}`));
    };

    xhr.onerror = () =>
      reject(new Error("Network error while uploading to Supabase Storage."));
    xhr.ontimeout = () =>
      reject(new Error("Storage upload timed out. Please check your connection and retry."));
    xhr.onabort = () => reject(new Error("Storage upload was cancelled."));

    xhr.send(file);
  });
}

async function readImageDimensions(
  file: File,
  mimeType: string
): Promise<{ width?: number; height?: number }> {
  if (!mimeType.startsWith("image/")) return {};

  return new Promise((resolve) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({});
    };
    image.src = objectUrl;
  });
}


interface ClientPortalProps {
  clientOrg: ClientOrganization;
  initialScreens: StandeeDevice[];
  initialMedia: MediaItem[];
  clientEmail: string;
  isPreview?: boolean;
}

export function ClientPortalDashboard({
  clientOrg,
  initialScreens = [],
  initialMedia = [],
  clientEmail,
  isPreview = false,
}: ClientPortalProps) {
  const router = useRouter();
  const [screens, setScreens] = useState<StandeeDevice[]>(initialScreens);
  const [media, setMedia] = useState<MediaItem[]>(initialMedia);
  const [selectedScreenIds, setSelectedScreenIds] = useState<string[]>(
    initialScreens.map((s) => s.id)
  );

  // Pairing Modal State
  const [showPairModal, setShowPairModal] = useState(false);
  const [pairScreenName, setPairScreenName] = useState("");
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  // Media Upload State
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Playback Action State
  const [actionLoading, setActionLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [billingLoading, setBillingLoading] = useState<string | null>(null);
  const [unpairingId, setUnpairingId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isSuspended =
    clientOrg.status === "suspended" ||
    clientOrg.plan_status === "suspended";
  const maxStorageBytes =
    clientOrg.max_storage_bytes ||
    Math.max(1, clientOrg.storage_limit_mb) * 1024 * 1024;
  const storageUsedBytes = media.reduce(
    (total, item) => total + Number(item.size_bytes || 0),
    0
  );
  const storageUsedPct = maxStorageBytes
    ? Math.min(100, (storageUsedBytes / maxStorageBytes) * 100)
    : 0;
  const screenUsedPct = clientOrg.screen_limit
    ? Math.min(100, (screens.length / clientOrg.screen_limit) * 100)
    : 0;
  const storageFull = storageUsedBytes >= maxStorageBytes;

  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
    }
    return `${Math.round(bytes / (1024 * 1024))} MB`;
  };

  const formatPlanDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toISOString().slice(0, 10);
  };

  const handleBillingCheckout = async (
    plan: "starter" | "standard" | "enterprise"
  ) => {
    if (isSuspended) {
      showToast("Account suspended. Contact your platform administrator.");
      return;
    }
    setBillingLoading(plan);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = (await response.json()) as {
        configured?: boolean;
        checkoutUrl?: string;
        error?: string;
        message?: string;
      };
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      showToast(data.message || data.error || "Billing is not available yet.");
    } catch {
      showToast("Could not start checkout. Please try again.");
    } finally {
      setBillingLoading(null);
    }
  };

  // Toggle single screen selection
  const toggleScreenSelection = (id: string) => {
    setSelectedScreenIds((prev) =>
      prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
    );
  };

  const selectAllScreens = () => {
    if (selectedScreenIds.length === screens.length) {
      setSelectedScreenIds([]);
    } else {
      setSelectedScreenIds(screens.map((s) => s.id));
    }
  };

  // Free a screen slot and detach the standee from this organization.
  const handleUnpairScreen = async (screen: StandeeDevice) => {
    if (unpairingId) return;

    const confirmed = window.confirm(
      `Unpair "${screen.name}"?\n\nThe screen will stop playing your ads and return to the pairing screen. This frees one screen slot immediately.`
    );
    if (!confirmed) return;

    setUnpairingId(screen.id);
    try {
      const response = await fetch(`/api/client/screens/${screen.id}/unpair`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        screensRemaining?: number;
        screenLimit?: number | null;
      };

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "The screen could not be unpaired."
        );
      }

      setScreens((prev) => prev.filter((s) => s.id !== screen.id));
      setSelectedScreenIds((prev) => prev.filter((id) => id !== screen.id));
      showToast(
        `Screen unpaired. ${data.screensRemaining ?? screens.length - 1}/${
          data.screenLimit ?? clientOrg.screen_limit
        } slots in use.`
      );
      router.refresh();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not unpair the screen."
      );
    } finally {
      setUnpairingId(null);
    }
  };

  // 1. Generate 6-character pairing code
  const handleOpenPairModal = async () => {
    setShowPairModal(true);
    setPairingCode(null);
    setPairError(null);
    setGeneratingCode(true);

    const res = await generatePairingCodeAction(pairScreenName || undefined);
    setGeneratingCode(false);

    if ("error" in res && res.error) {
      setPairError(res.error);
    } else if ("code" in res && res.code) {
      // The player accepts only uppercase alphanumerics, with no hyphen.
      setPairingCode(res.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""));
    }
  };

  // 2. Direct-to-Supabase media upload (bypasses Vercel's 4.5 MB body limit)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (storageFull) {
      showToast("Storage limit reached. Delete media or upgrade your plan.");
      e.target.value = "";
      return;
    }

    setUploadError(null);
    setUploading(true);
    setUploadProgress(1);
    setUploadNotice("Validating files...");

    let successCount = 0;
    let projectedBytes = storageUsedBytes;

    try {
      for (const file of files) {
        validateUploadFile(file);
      }

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const mimeType = resolveUploadMime(file);
        const isVideo = mimeType.startsWith("video/");

        if (projectedBytes + file.size > maxStorageBytes) {
          throw new Error(
            `${file.name}: storage limit would be exceeded. Delete media or upgrade your plan.`
          );
        }

        const dimensions = await readImageDimensions(file, mimeType);

        setUploadNotice(
          `Requesting secure upload URL for ${file.name} (${i + 1}/${files.length})...`
        );

        const signed = await readJsonResponse<{
          uploadUrl: string;
          storagePath: string;
        }>(
          await fetch("/api/client/media/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: file.name,
              contentType: mimeType,
              size: file.size,
            }),
          })
        );

        if (!signed.uploadUrl || !signed.storagePath) {
          throw new Error(`${file.name}: upload URL was not returned by the server.`);
        }

        setUploadNotice(
          `Uploading ${file.name} directly to secure cloud storage (${i + 1}/${files.length})...`
        );

        await uploadToSignedUrl(file, signed.uploadUrl, mimeType, (ratio) => {
          const completed = i + ratio;
          setUploadProgress(Math.max(1, Math.min(90, Math.round((completed / files.length) * 90))));
        });

        setUploadNotice(`Registering ${file.name} (${i + 1}/${files.length})...`);
        setUploadProgress(
          Math.max(1, Math.min(99, Math.round(((i + 1) / files.length) * 100)))
        );

        const uploaded = await readJsonResponse<{
          media: {
            id: string;
            title: string;
            type: "image" | "video";
            storage_path: string;
            size_bytes: number;
            width?: number | null;
            height?: number | null;
            duration_sec: number;
          };
        }>(
          await fetch("/api/client/media/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              storagePath: signed.storagePath,
              mimeType,
              sizeBytes: file.size,
              title: file.name.replace(/\.[^/.]+$/, ""),
              width: dimensions.width,
              height: dimensions.height,
              durationSec: isVideo ? 15 : 10,
            }),
          })
        );

        if (!uploaded.media) {
          throw new Error(`${file.name}: the uploaded media could not be registered.`);
        }

        successCount++;
        projectedBytes += Number(uploaded.media.size_bytes || file.size);
        const newItem: MediaItem = {
          id: uploaded.media.id,
          org_id: clientOrg.id,
          title: uploaded.media.title,
          type: uploaded.media.type,
          storage_path: uploaded.media.storage_path,
          url: `/api/v1/device/media-url?id=${uploaded.media.id}`,
          width: uploaded.media.width ?? undefined,
          height: uploaded.media.height ?? undefined,
          size_bytes: uploaded.media.size_bytes,
          duration_sec: uploaded.media.duration_sec,
          display_order: media.length + successCount,
          created_at: new Date().toISOString(),
        };
        setMedia((prev) => [...prev, newItem]);
      }

      setUploadProgress(100);
      setUploadNotice("Upload complete.");
      setTimeout(() => {
        setUploading(false);
        setUploadNotice(null);
        setUploadProgress(0);
      }, 600);

      if (successCount > 0) {
        showToast(`Added ${successCount} high-resolution ad(s) to playlist.`);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Upload failed. Please try again.";
      setUploading(false);
      setUploadNotice(null);
      setUploadError(message);
      showToast(message);
    } finally {
      e.target.value = "";
    }
  };

  // 3. Delete Media Item
  const handleDeleteMedia = async (mediaId: string) => {
    if (!window.confirm("Remove this ad from your screen playlist?")) return;

    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
    const res = await deleteClientMediaAction(mediaId);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      showToast("Ad removed from playlist.");
    }
  };

  // 4. Update Duration
  const handleUpdateDuration = async (mediaId: string, currentDuration: number) => {
    const input = prompt("Set ad display duration in seconds (5 to 60):", currentDuration.toString());
    if (!input) return;
    const sec = parseInt(input);
    if (isNaN(sec) || sec < 5 || sec > 60) {
      alert("Please enter a valid duration between 5 and 60 seconds.");
      return;
    }

    setMedia((prev) =>
      prev.map((m) => (m.id === mediaId ? { ...m, duration_sec: sec } : m))
    );

    await updateMediaDurationAction(mediaId, sec);
    showToast(`Ad duration updated to ${sec}s.`);
  };

  // 5. Playback Controls (Start / Pause / Resume / Stop)
  const handlePlaybackCommand = async (type: "start" | "pause" | "resume" | "stop") => {
    if (selectedScreenIds.length === 0) {
      showToast("Please select at least 1 screen.");
      return;
    }
    if (media.length === 0 && (type === "start" || type === "resume")) {
      showToast("Please upload at least 1 ad image or video before starting playback.");
      return;
    }

    setActionLoading(true);

    // Optimistic UI updates
    setScreens((prev) =>
      prev.map((s) => {
        if (selectedScreenIds.includes(s.id)) {
          if (type === "start" || type === "resume") {
            return { ...s, paused: false, kiosk_active: true, state: "playing" };
          }
          if (type === "pause") {
            return { ...s, paused: true, state: "paused" };
          }
          if (type === "stop") {
            return { ...s, paused: false, kiosk_active: false, state: "idle" };
          }
        }
        return s;
      })
    );

    const res = await controlClientPlaybackAction(selectedScreenIds, type);
    setActionLoading(false);

    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      if (type === "start") {
        showToast(`Ads started on ${res.count} screen(s). Hardware kiosk lock is active.`);
      } else if (type === "pause") {
        showToast(`Playback paused on ${res.count} screen(s).`);
      } else if (type === "resume") {
        showToast(`Playback resumed on ${res.count} screen(s).`);
      } else if (type === "stop") {
        showToast(`Playback stopped on ${res.count} screen(s). Screen unlocked.`);
      }
    }
  };

  const selectedCount = selectedScreenIds.length;

  return (
    <div className="min-h-screen bg-neutral-950 text-white font-sans">
      {/* Super Admin Read-Only Preview Mode Banner */}
      {isPreview && (
        <div className="bg-amber-500 text-black px-6 py-2.5 text-xs font-bold flex items-center justify-between sticky top-0 z-50 shadow-md">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <span>Super Admin Read-Only Preview Mode: Inspecting Client Console for {clientOrg.name}</span>
          </div>
          <Link href="/admin" className="underline hover:text-neutral-900 font-black">
            Return to Admin Portal &rarr;
          </Link>
        </div>
      )}

      {/* Account Suspended Alert Banner */}
      {isSuspended && (
        <div className="bg-red-950 border-b border-red-800 text-red-200 px-6 py-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>ACCOUNT SUSPENDED: Your standee license has been suspended by the administrator. Ad loops are paused.</span>
          </div>
          <span className="text-red-400">Contact your Platform Administrator</span>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-neutral-800 bg-neutral-900/90 backdrop-blur px-6 py-4 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center font-black text-white text-lg shadow-md">
              {clientOrg.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-headline font-black text-lg tracking-tight uppercase">
                  {clientOrg.name}
                </h1>
                <span className="text-[10px] bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-full border border-neutral-700 font-semibold uppercase">
                  {clientOrg.plan} Plan
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Standee Displays &amp; Content Loop Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isSuspended || screens.length >= clientOrg.screen_limit}
              onClick={handleOpenPairModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold transition shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title={screens.length >= clientOrg.screen_limit ? "Screen limit reached" : "Pair new screen"}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pair Standee ({screens.length}/{clientOrg.screen_limit})</span>
            </button>

            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-neutral-800 hover:bg-neutral-800 text-neutral-400 hover:text-white text-xs font-medium transition cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-neutral-800 border border-neutral-700 text-white text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-green-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* SECTION 1: ASSIGNED STANDEE SCREENS */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
                <Monitor className="w-5 h-5 text-red-500" />
                <span>1. Select Standee Screens</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Choose which assigned screens will run your uploaded ads.
              </p>
            </div>

            {screens.length > 0 && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={selectAllScreens}
                  className="text-xs font-semibold text-neutral-400 hover:text-white transition underline cursor-pointer"
                >
                  {selectedScreenIds.length === screens.length ? "Deselect All" : "Select All Screens"}
                </button>
              </div>
            )}
          </div>

          {screens.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-neutral-800 rounded-2xl">
              <Monitor className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-white mb-1">No Standee Screens Paired Yet</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto mb-5">
                Connect your physical Windows PC or Android Standee display by generating a 6-character pairing code.
              </p>
              <button
                type="button"
                disabled={isSuspended}
                onClick={handleOpenPairModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Pair First Screen</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {screens.map((screen) => {
                const isSelected = selectedScreenIds.includes(screen.id);
                const isOnline = screen.state !== "offline" && screen.status === "active";
                return (
                  <div
                    key={screen.id}
                    onClick={() => toggleScreenSelection(screen.id)}
                    className={`relative p-5 rounded-2xl border transition-all cursor-pointer select-none ${
                      isSelected
                        ? "bg-neutral-900 border-red-600/80 shadow-lg shadow-red-600/10"
                        : "bg-neutral-900/40 border-neutral-800 hover:border-neutral-700 opacity-75"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // Controlled by card click
                          className="w-4 h-4 rounded text-red-600 border-neutral-700 bg-neutral-950 focus:ring-red-500 cursor-pointer"
                        />
                        <span className="font-bold text-sm text-white">{screen.name}</span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isOnline
                            ? "bg-green-500/20 text-green-400 border border-green-500/30"
                            : "bg-neutral-800 text-neutral-400 border border-neutral-700"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? "bg-green-400 animate-pulse" : "bg-neutral-500"}`} />
                        <span>{isOnline ? "Online" : "Offline"}</span>
                      </span>
                    </div>

                    <div className="text-xs text-neutral-400 space-y-1">
                      <div className="flex items-center gap-1.5">
                        {screen.platform === "windows" ? (
                          <Monitor className="w-3.5 h-3.5 text-blue-400" />
                        ) : (
                          <Smartphone className="w-3.5 h-3.5 text-green-400" />
                        )}
                        <span>{screen.platform} Display • {screen.resolution}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500 font-mono">
                        ID: {screen.id.slice(0, 18)}...
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-neutral-800 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-neutral-500">Live State</span>
                        <span className={`font-bold capitalize ${screen.state === "playing" ? "text-green-400" : screen.state === "paused" ? "text-amber-400" : "text-neutral-400"}`}>
                          {screen.state}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={unpairingId !== null}
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleUnpairScreen(screen);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-950/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 transition hover:border-red-700 hover:bg-red-950/40 hover:text-red-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        title={`Unpair ${screen.name}`}
                      >
                        {unpairingId === screen.id ? (
                          <Loader2 className="w-3 h-3 animate-spin text-red-400" />
                        ) : (
                          <Unlink className="w-3 h-3" />
                        )}
                        <span>{unpairingId === screen.id ? "Unpairing" : "Unpair"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 2: UPLOAD & MANAGE HIGH-RESOLUTION ADS */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
                  <Upload className="w-5 h-5 text-red-500" />
                  <span>2. Upload &amp; Manage Ads</span>
                </h2>
                <span className="text-xs font-mono font-bold bg-neutral-800 text-neutral-300 px-2.5 py-0.5 rounded-full">
                  {media.length} Ads Loaded
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-1">
                Drag-and-drop original quality JPG, PNG, WebP and MP4 video (up to 50 MB each).
                Files upload directly to secure cloud storage with no compression.
              </p>
            </div>

            {/* Upload Button */}
            <div>
              <label
                className={`inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full text-xs font-bold transition shadow-sm border border-neutral-700 ${
                  isSuspended || uploading || storageFull ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                }`}
                title={storageFull ? "Storage limit reached" : "Upload media"}
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin text-red-500" /> : <Plus className="w-4 h-4 text-red-500" />}
                <span>{uploading ? "Uploading Original..." : storageFull ? "Storage Full" : "Upload Photos / Videos"}</span>
                <input
                  type="file"
                  multiple
                  disabled={isSuspended || uploading || storageFull}
                  accept="image/jpeg,image/png,image/webp,video/mp4"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Upload Progress / Error Panel */}
          {(uploading || uploadError) && (
            <div
              className={`mb-6 p-4 rounded-2xl bg-neutral-950 border space-y-2 ${
                uploadError ? "border-red-800/80" : "border-neutral-800"
              }`}
            >
              <div className="flex justify-between gap-4 text-xs text-neutral-400">
                <span className={uploadError ? "text-red-300" : ""}>
                  {uploadError ? "Upload failed" : uploadNotice}
                </span>
                <span
                  className={`font-mono font-bold shrink-0 ${
                    uploadError ? "text-red-400" : "text-white"
                  }`}
                >
                  {uploadProgress}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    uploadError ? "bg-red-500" : "bg-red-600"
                  }`}
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              {uploadError && (
                <div className="flex items-start justify-between gap-3 pt-1">
                  <p className="text-xs text-red-300 break-words">{uploadError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadError(null);
                      setUploadNotice(null);
                      setUploadProgress(0);
                    }}
                    className="text-[11px] font-bold text-red-300 hover:text-white underline underline-offset-2 shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Ads Grid */}
          {media.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-neutral-800 rounded-2xl">
              <Upload className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-white mb-1">No Ads in Playlist Yet</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                Upload your high-resolution banner images or commercial video clips to start your automated loop.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {media.map((ad, idx) => {
                const isUnder1080p = (ad.width && ad.width < 1920) || (ad.height && ad.height < 1080);
                return (
                  <div
                    key={ad.id}
                    className="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm flex flex-col justify-between"
                  >
                    <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
                      {ad.type === "video" ? (
                        <video
                          src={ad.url}
                          muted
                          loop
                          autoPlay
                          playsInline
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={ad.url}
                          alt={ad.title}
                          className="w-full h-full object-contain"
                        />
                      )}

                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold uppercase tracking-wider text-white">
                        #{idx + 1} {ad.type}
                      </div>

                      {ad.width && ad.height && (
                        <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-mono text-neutral-300">
                          {ad.width}x{ad.height}
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-white truncate" title={ad.title}>
                          {ad.title}
                        </h4>
                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(ad.id)}
                          className="p-1.5 text-neutral-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition shrink-0 cursor-pointer"
                          title="Remove Ad"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isUnder1080p && (
                        <div className="flex items-center gap-1 text-[11px] text-amber-400 bg-amber-950/40 border border-amber-800/40 px-2 py-1 rounded">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>Resolution lower than 1080p display</span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-xs">
                        <span className="text-[11px] text-neutral-400 font-mono">
                          Duration: {ad.duration_sec}s
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateDuration(ad.id, ad.duration_sec)}
                          className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer"
                        >
                          Change
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 3: PLAYBACK CONTROLS (START / PAUSE / RESUME / STOP) */}
        <section className="bg-red-600 rounded-3xl p-6 sm:p-8 text-center shadow-xl shadow-red-600/20">
          <h3 className="font-headline font-black text-2xl sm:text-3xl uppercase tracking-tight text-white mb-2">
            3. Run Ads on Selected Screens
          </h3>
          <p className="text-sm text-white/90 max-w-xl mx-auto mb-6">
            Starting ads will automatically put target screens into Kiosk Lock mode (fullscreen, touch/shortcuts locked, cursor hidden).
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isSuspended || actionLoading || selectedCount === 0 || media.length === 0}
              onClick={() => handlePlaybackCommand("start")}
              className="inline-flex items-center gap-2.5 px-8 py-3.5 bg-white text-red-600 hover:bg-neutral-100 rounded-full font-headline font-black text-sm uppercase tracking-wider transition shadow-2xl active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-red-600" />}
              <span>Start Ads ({selectedCount} Selected)</span>
            </button>

            <button
              type="button"
              disabled={isSuspended || actionLoading || selectedCount === 0}
              onClick={() => handlePlaybackCommand("pause")}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-black/30 hover:bg-black/50 text-white rounded-full font-bold text-xs uppercase tracking-wider transition border border-white/20 cursor-pointer disabled:opacity-50"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>

            <button
              type="button"
              disabled={isSuspended || actionLoading || selectedCount === 0}
              onClick={() => handlePlaybackCommand("resume")}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-black/30 hover:bg-black/50 text-white rounded-full font-bold text-xs uppercase tracking-wider transition border border-white/20 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Resume</span>
            </button>

            <button
              type="button"
              disabled={isSuspended || actionLoading || selectedCount === 0}
              onClick={() => handlePlaybackCommand("stop")}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-black/30 hover:bg-black/50 text-white rounded-full font-bold text-xs uppercase tracking-wider transition border border-white/20 cursor-pointer disabled:opacity-50"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop &amp; Exit Kiosk</span>
            </button>
          </div>
        </section>

        {/* SECTION 4: CLIENT ORGANIZATION PROFILE, PLAN & USAGE */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-red-500" />
                <span>4. Plan, Usage &amp; Account Details</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Your commercial plan, hard quotas, and active organization profile.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {clientOrg.plan_status && clientOrg.plan_status !== "active" && (
                <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                  {clientOrg.plan_status.replace("_", " ")}
                </span>
              )}
              <span
                className={`text-xs px-3 py-1 rounded-full font-bold uppercase tracking-wider border ${
                  isSuspended
                    ? "bg-red-500/20 text-red-400 border-red-500/30"
                    : "bg-green-500/10 text-green-400 border-green-500/20"
                }`}
              >
                {isSuspended ? "Suspended" : "Active License"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Plan & Usage Card */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold">
                    Current Plan
                  </p>
                  <h3 className="font-headline font-black text-2xl text-white capitalize mt-0.5">
                    {clientOrg.plan}
                  </h3>
                </div>
                <div className="w-11 h-11 rounded-xl bg-red-950/60 border border-red-800 text-red-500 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-400 flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5" /> Screens
                    </span>
                    <span className="font-mono font-bold text-white">
                      {screens.length} / {clientOrg.screen_limit}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${screenUsedPct >= 100 ? "bg-red-500" : "bg-emerald-500"}`}
                      style={{ width: `${screenUsedPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-400 flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5" /> Storage
                    </span>
                    <span className="font-mono font-bold text-white">
                      {formatBytes(storageUsedBytes)} / {formatBytes(maxStorageBytes)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${storageUsedPct >= 100 ? "bg-red-500" : "bg-blue-500"}`}
                      style={{ width: `${storageUsedPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60 text-xs">
                  <span className="text-neutral-400">Media Library</span>
                  <span className="font-bold text-white">{media.length} Active Files</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60 text-xs">
                  <span className="text-neutral-400">Plan Expiry Date</span>
                  <span className="font-mono font-bold text-neutral-200">
                    {formatPlanDate(clientOrg.plan_expiry_date)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 text-xs">
                  <span className="text-neutral-400">Screen Security Kiosk</span>
                  <span className="text-green-400 font-bold flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" /> Enforced While Playing
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-800">
                <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-2">
                  Change Plan
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(["starter", "standard", "enterprise"] as const).map((plan) => (
                    <button
                      key={plan}
                      type="button"
                      disabled={isSuspended || billingLoading !== null || clientOrg.plan === plan}
                      onClick={() => handleBillingCheckout(plan)}
                      className={`px-3 py-2 rounded-xl text-[11px] font-bold capitalize transition border ${
                        clientOrg.plan === plan
                          ? "bg-neutral-800 text-neutral-400 border-neutral-700 cursor-default"
                          : "bg-red-600 hover:bg-red-700 text-white border-red-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      }`}
                    >
                      {billingLoading === plan ? (
                        <span className="inline-flex items-center gap-1.5 justify-center">
                          <Loader2 className="w-3 h-3 animate-spin" /> Starting...
                        </span>
                      ) : (
                        plan
                      )}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-neutral-500 mt-2">
                  Billing is handled securely by the configured payment provider.
                </p>
              </div>
            </div>

            {/* Organization Profile Card */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center gap-3 pb-4 border-b border-neutral-800">
                <div className="w-12 h-12 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center font-black text-white text-lg">
                  {clientOrg.name.charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">{clientOrg.name}</h3>
                  <p className="text-xs text-neutral-400">Verified Commercial Organization</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60">
                  <span className="text-neutral-400">Billing Contact</span>
                  <span className="font-bold text-white truncate max-w-[60%]" title={clientEmail}>
                    {clientEmail}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60">
                  <span className="text-neutral-400">Subscription Plan</span>
                  <span className="font-bold text-white capitalize">{clientOrg.plan} Tier</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60">
                  <span className="text-neutral-400">Account Status</span>
                  <span className="font-bold text-white capitalize">{clientOrg.status}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60">
                  <span className="text-neutral-400">Paired Standee Displays</span>
                  <span className="font-bold text-white">
                    {screens.length} / {clientOrg.screen_limit} Allowed
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-neutral-400">Plan Renewal</span>
                  <span className="font-mono font-bold text-neutral-200">
                    {formatPlanDate(clientOrg.plan_expiry_date)}
                  </span>
                </div>
              </div>

              {clientOrg.plan_status === "past_due" && (
                <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/50 text-[11px] text-amber-300">
                  Payment is past due. Update billing details to avoid suspension.
                </div>
              )}
              {isSuspended && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-[11px] text-red-300">
                  Your account is suspended. Contact your platform administrator to reactivate.
                </div>
              )}
            </div>
          </div>
        </section>

      </main>

      {/* PAIR STANDEE MODAL */}
      {showPairModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-center">
            <button
              type="button"
              onClick={() => setShowPairModal(false)}
              className="absolute top-5 right-5 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-red-950/60 border border-red-800 text-red-500 flex items-center justify-center mx-auto mb-4">
              <Monitor className="w-6 h-6" />
            </div>

            <h3 className="font-headline font-black text-xl uppercase tracking-tight text-white mb-2">
              Pair Standee Screen
            </h3>
            <p className="text-xs text-neutral-400 mb-6 leading-relaxed">
              Launch the AdScreen Standee App on your physical screen and enter this one-time 6-character pairing code:
            </p>

            {generatingCode ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
                <span className="text-xs text-neutral-400">Generating secure one-time code...</span>
              </div>
            ) : pairError ? (
              <div className="p-4 rounded-2xl bg-red-950/60 border border-red-800 text-xs text-red-300 mb-4">
                {pairError}
              </div>
            ) : pairingCode ? (
              <div className="space-y-4">
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6">
                  <span className="text-[10px] text-neutral-500 uppercase tracking-widest block mb-2 font-mono">
                    One-Time Pairing Code
                  </span>
                  <div className="font-mono font-black text-3xl sm:text-4xl text-white tracking-widest selection:bg-red-500">
                    {pairingCode}
                  </div>
                  <span className="text-[11px] text-amber-400 font-mono mt-3 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Valid for 10 minutes</span>
                  </span>
                </div>

                <p className="text-[11px] text-neutral-400">
                  Once entered on the screen, the display will automatically exchange this code for a cryptographic token and connect to your portal.
                </p>
              </div>
            ) : null}

            <div className="pt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowPairModal(false)}
                className="px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full text-xs font-bold cursor-pointer"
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
