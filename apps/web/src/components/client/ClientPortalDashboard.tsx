"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import {
  controlClientPlaybackAction,
  deleteClientMediaAction,
  generatePairingCodeAction,
  getClientScreenSummariesAction,
  savePerScreenAssignmentsAction,
  updateClientDeviceDisplayAction,
  updateMediaDurationAction,
} from "@/app/client/actions";
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  HardDrive,
  HelpCircle,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Square,
  Trash2,
  Unlink,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ClientOrganization,
  DeviceOrientation,
  MediaItem,
  StandeeDevice,
  TickerSettings,
} from "@/lib/types/saas";
import { ProofOfPlayCard } from "@/components/analytics/ProofOfPlayCard";
import { DeviceConnectivityBadges } from "@/components/device/DeviceConnectivityBadges";
import { isEnrolledDeviceStatus } from "@/lib/device/status";
import { TutorialVideoPlayer } from "@/components/TutorialVideoPlayer";
import {
  CLIENT_STORAGE_QUOTA_BYTES,
  formatStorageUsageMb,
} from "@/lib/media/limits";

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
]);
const EXTENSION_MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
};

function getMaxUploadBytes(mime: string, r2UploadEnabled: boolean): number {
  if (r2UploadEnabled) {
    return mime.startsWith("video/") ? 100 * 1024 * 1024 : 15 * 1024 * 1024;
  }
  return 50 * 1024 * 1024;
}

type AssignmentMode = "same" | "different";

const EMPTY_SCREENS: StandeeDevice[] = [];
const EMPTY_MEDIA: MediaItem[] = [];

const ORIENTATION_LABELS: Record<DeviceOrientation, string> = {
  portrait: "Portrait",
  reverse_portrait: "Reverse Portrait",
  landscape: "Landscape",
};

const NEXT_ORIENTATION: Record<DeviceOrientation, DeviceOrientation> = {
  portrait: "reverse_portrait",
  reverse_portrait: "landscape",
  landscape: "portrait",
};

type ScreenSummary = {
  deviceId: string;
  kind: "none" | "synced" | "custom";
  label: string;
  itemCount: number;
  totalSeconds: number;
  mediaTitles: string[];
  syncGroupId: string | null;
  playlistStartedAt: string | null;
};

function resolveUploadMime(file: File): string {
  const declared = file.type.trim().toLowerCase();
  if (declared) return declared;
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  return EXTENSION_MIME_TYPES[extension] || "";
}

function validateUploadFile(file: File, r2UploadEnabled: boolean): string {
  const mime = resolveUploadMime(file);
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(mime)) {
    throw new Error(
      `${file.name}: unsupported file type. Allowed formats: JPG, PNG, WebP, MP4, MOV.`
    );
  }
  if (file.size <= 0) throw new Error(`${file.name}: the file is empty.`);
  const maxBytes = getMaxUploadBytes(mime, r2UploadEnabled);
  if (file.size > maxBytes) {
    const maxLabel = r2UploadEnabled
      ? mime.startsWith("video/")
        ? "100 MB"
        : "15 MB"
      : "50 MB";
    throw new Error(
      `${file.name}: file is too large. Maximum allowed size is ${maxLabel}.`
    );
  }
  return mime;
}

const IMAGE_COMPRESSION_THRESHOLD_BYTES = 500 * 1024;
const IMAGE_COMPRESSION_MAX_DIMENSION = 1920;
const IMAGE_COMPRESSION_QUALITY = 0.85;

/** Large images are resized before upload; videos are always sent untouched. */
function compressLargeImage(file: File, mimeType: string): Promise<File> {
  if (!mimeType.startsWith("image/") || file.size <= IMAGE_COMPRESSION_THRESHOLD_BYTES) {
    return Promise.resolve(file);
  }

  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const scale = Math.min(
          1,
          IMAGE_COMPRESSION_MAX_DIMENSION /
            Math.max(image.naturalWidth || 1, image.naturalHeight || 1)
        );
        const width = Math.max(1, Math.round((image.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((image.naturalHeight || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image compression is not available in this browser.");
        const outputMime = mimeType === "image/webp" ? "image/webp" : "image/jpeg";
        // JPEG has no alpha channel; flatten transparency so logos stay legible.
        if (outputMime === "image/jpeg") {
          context.fillStyle = "#FFFFFF";
          context.fillRect(0, 0, width, height);
        }
        context.drawImage(image, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error(`${file.name}: the image could not be compressed.`));
              return;
            }
            const extension = outputMime === "image/webp" ? "webp" : "jpg";
            const name = `${file.name.replace(/\.[^/.]+$/, "")}.${extension}`;
            resolve(new File([blob], name, { type: outputMime, lastModified: Date.now() }));
          },
          outputMime,
          IMAGE_COMPRESSION_QUALITY
        );
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    image.src = objectUrl;
  });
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
  provider: "supabase" | "s3" | undefined,
  onProgress: (ratio: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", contentType);
    // Supabase signed uploads accept an explicit non-upsert flag. S3/R2/B2
    // presigned PUT URLs reject unknown signed headers, so only send it to
    // Supabase.
    if (provider !== "s3") {
      xhr.setRequestHeader("x-upsert", "false");
    }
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
        // keep raw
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
  initialScreens?: StandeeDevice[];
  initialMedia?: MediaItem[];
  devices?: StandeeDevice[];
  mediaItems?: MediaItem[];
  clientEmail: string;
  isPreview?: boolean;
  hasTutorialVideo?: boolean;
  r2UploadEnabled?: boolean;
}

export function ClientPortalDashboard({
  clientOrg,
  initialScreens = EMPTY_SCREENS,
  initialMedia = EMPTY_MEDIA,
  devices,
  mediaItems,
  clientEmail,
  isPreview = false,
  hasTutorialVideo = false,
  r2UploadEnabled = false,
}: ClientPortalProps) {
  const resolvedInitialScreens = devices ?? initialScreens;
  const resolvedInitialMedia = mediaItems ?? initialMedia;
  const router = useRouter();
  const [screens, setScreens] = useState<StandeeDevice[]>(resolvedInitialScreens);
  const [media, setMedia] = useState<MediaItem[]>(resolvedInitialMedia);
  const [selectedScreenIds, setSelectedScreenIds] = useState<string[]>(
    resolvedInitialScreens.map((s) => s.id)
  );
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>("same");
  const [sameSelectedMediaIds, setSameSelectedMediaIds] = useState<string[]>(
    resolvedInitialMedia.map((m) => m.id)
  );
  const [perScreenMediaIds, setPerScreenMediaIds] = useState<Record<string, string[]>>({});
  const [summaries, setSummaries] = useState<Record<string, ScreenSummary>>({});
  const [savingScreenId, setSavingScreenId] = useState<string | null>(null);
  const [displayBusyId, setDisplayBusyId] = useState<string | null>(null);
  const [displayError, setDisplayError] = useState<string | null>(null);

  const [showPairModal, setShowPairModal] = useState(false);
  const [pairScreenName, setPairScreenName] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [actionLoading, setActionLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [billingLoading, setBillingLoading] = useState<string | null>(null);
  const [unpairingId, setUnpairingId] = useState<string | null>(null);

  const [tickerEnabled, setTickerEnabled] = useState(false);
  const [tickerText, setTickerText] = useState("");
  const [tickerBgColor, setTickerBgColor] = useState("#0F172A");
  const [tickerTextColor, setTickerTextColor] = useState("#FFFFFF");
  const [tickerSpeed, setTickerSpeed] = useState<"slow" | "normal" | "fast">("normal");
  const [tickerTarget, setTickerTarget] = useState<"selected" | "all">("selected");
  const [tickerSaving, setTickerSaving] = useState(false);
  const tickerHydratedRef = useRef(false);

  // Hydrate the ticker editor exactly once. Server-rendered device rows are the
  // fastest source; the endpoint fills in older schemas and JSONB-only setups.
  useEffect(() => {
    if (tickerHydratedRef.current) return;
    tickerHydratedRef.current = true;

    const applyTicker = (ticker: TickerSettings) => {
      setTickerEnabled(ticker.enabled);
      setTickerText(ticker.text || "");
      setTickerBgColor(ticker.bg_color || "#0F172A");
      setTickerTextColor(ticker.text_color || "#FFFFFF");
      if (ticker.speed === "slow" || ticker.speed === "normal" || ticker.speed === "fast") {
        setTickerSpeed(ticker.speed);
      }
    };

    const seededTicker = resolvedInitialScreens.find(
      (screen) => screen.ticker && (screen.ticker.enabled || screen.ticker.text.trim())
    )?.ticker;
    if (seededTicker) applyTicker(seededTicker);

    const ids = resolvedInitialScreens.map((screen) => screen.id);
    const query = ids.length > 0 ? `?screenIds=${encodeURIComponent(ids.join(","))}` : "";
    void fetch(`/api/client/ticker${query}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json().catch(() => ({}))) as { ticker?: TickerSettings };
        if (data.ticker) applyTicker(data.ticker);
      })
      .catch(() => {
        // Hydration is best-effort; defaults stay usable when the API is down.
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync server-refreshed screen status (online/offline, state) into local state
  // after each 10s poll without losing the client's in-progress selections.
  // This must use the resolved prop: the page supplies `devices`, not
  // `initialScreens`, and syncing from the latter wiped every paired screen.
  useEffect(() => {
    setScreens(resolvedInitialScreens);
    setSelectedScreenIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = prev.filter((id) => resolvedInitialScreens.some((s) => s.id === id));
      return valid.length === prev.length ? prev : valid;
    });
  }, [resolvedInitialScreens]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isSuspended =
    clientOrg.status === "suspended" || clientOrg.plan_status === "suspended";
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
    return Number.isNaN(date.getTime()) ? "-" : date.toISOString().slice(0, 10);
  };

  const refreshSummaries = async (ids: string[] = screens.map((s) => s.id)) => {
    if (ids.length === 0) {
      setSummaries({});
      return;
    }
    try {
      const res = await getClientScreenSummariesAction(ids);
      if (res && "summaries" in res && res.summaries) {
        setSummaries(res.summaries as Record<string, ScreenSummary>);
      }
    } catch {
      // polling errors are non-fatal
    }
  };

  // 10s auto-polling for screen and playlist status
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      await refreshSummaries(screens.map((s) => s.id));
      if (!cancelled) router.refresh();
    };
    void refreshSummaries(screens.map((s) => s.id));
    const timer = setInterval(() => void tick(), 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screens.map((s) => s.id).join(",")]);

  // Keep selections in sync when media list changes.
  useEffect(() => {
    const allIds = media.map((m) => m.id);
    setSameSelectedMediaIds((prev) => {
      const kept = prev.filter((id) => allIds.includes(id));
      const added = allIds.filter((id) => !prev.includes(id));
      return [...kept, ...added];
    });
  }, [media]);

  const toggleScreenSelection = (id: string) => {
    setSelectedScreenIds((prev) =>
      prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
    );
  };

  const updateDisplaySetting = async (
    screen: StandeeDevice,
    patch: { orientation?: DeviceOrientation; muted?: boolean }
  ) => {
    if (displayBusyId) return;
    setDisplayBusyId(screen.id);
    setDisplayError(null);
    if (typeof patch.muted === "boolean") {
      setScreens((prev) =>
        prev.map((s) =>
          s.id === screen.id
            ? { ...s, muted: patch.muted as boolean, is_muted: patch.muted as boolean }
            : s
        )
      );
    }
    const result = await updateClientDeviceDisplayAction(screen.id, patch);
    if ("error" in result && result.error) {
      setDisplayError(result.error);
      setScreens((prev) =>
        prev.map((s) =>
          s.id === screen.id ? { ...s, muted: screen.muted, is_muted: screen.is_muted } : s
        )
      );
    } else {
      setScreens((prev) =>
        prev.map((s) =>
          s.id === screen.id
            ? {
                ...s,
                ...patch,
                ...(typeof patch.muted === "boolean" ? { is_muted: patch.muted } : {}),
              }
            : s
        )
      );
    }
    setDisplayBusyId(null);
  };

  const selectAllScreens = () => {
    if (selectedScreenIds.length === screens.length) {
      setSelectedScreenIds([]);
    } else {
      setSelectedScreenIds(screens.map((s) => s.id));
    }
  };

  const toggleSameMedia = (id: string) => {
    setSameSelectedMediaIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const togglePerScreenMedia = (screenId: string, mediaId: string) => {
    setPerScreenMediaIds((prev) => {
      const current = prev[screenId] ?? [];
      const next = current.includes(mediaId)
        ? current.filter((m) => m !== mediaId)
        : [...current, mediaId];
      return { ...prev, [screenId]: next };
    });
  };

  const copyFromScreen = (targetScreenId: string, sourceScreenId: string) => {
    if (!sourceScreenId) return;
    const source = perScreenMediaIds[sourceScreenId] ?? [];
    if (source.length === 0) {
      showToast("That screen has no ads selected to copy.");
      return;
    }
    setPerScreenMediaIds((prev) => ({ ...prev, [targetScreenId]: [...source] }));
    showToast("Selection copied. Click Save & Play to apply.");
  };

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
      showToast(error instanceof Error ? error.message : "Could not unpair the screen.");
    } finally {
      setUnpairingId(null);
    }
  };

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
      setPairingCode(res.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""));
    }
  };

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
      for (const file of files) validateUploadFile(file, r2UploadEnabled);

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const originalMime = resolveUploadMime(file);
        const isVideo = originalMime.startsWith("video/");
        const shouldCompress =
          !isVideo && file.size > IMAGE_COMPRESSION_THRESHOLD_BYTES;

        if (shouldCompress) {
          setUploadNotice(
            `Compressing ${file.name} for faster playback (${i + 1}/${files.length})...`
          );
        }
        const uploadFile = await compressLargeImage(file, originalMime);
        const mimeType = resolveUploadMime(uploadFile);

        if (projectedBytes + uploadFile.size > maxStorageBytes) {
          throw new Error(
            `${file.name}: storage limit would be exceeded. Delete media or upgrade your plan.`
          );
        }

        const dimensions = await readImageDimensions(uploadFile, mimeType);
        setUploadNotice(
          `Requesting secure upload URL for ${uploadFile.name} (${i + 1}/${files.length})...`
        );
        const signed = await readJsonResponse<{
          uploadUrl: string;
          storagePath: string;
          provider?: "supabase" | "s3";
        }>(
          await fetch("/api/client/media/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: uploadFile.name,
              contentType: mimeType,
              size: uploadFile.size,
            }),
          })
        );
        if (!signed.uploadUrl || !signed.storagePath) {
          throw new Error(`${file.name}: upload URL was not returned by the server.`);
        }

        setUploadNotice(
          `Uploading ${uploadFile.name} directly to secure cloud storage (${i + 1}/${files.length})...`
        );
        await uploadToSignedUrl(
          uploadFile,
          signed.uploadUrl,
          mimeType,
          signed.provider,
          (ratio) => {
            const completed = i + ratio;
            setUploadProgress(
              Math.max(1, Math.min(90, Math.round((completed / files.length) * 90)))
            );
          }
        );

        setUploadNotice(`Registering ${uploadFile.name} (${i + 1}/${files.length})...`);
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
              sizeBytes: uploadFile.size,
              title: uploadFile.name.replace(/\.[^/.]+$/, ""),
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
        projectedBytes += Number(uploaded.media.size_bytes || uploadFile.size);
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
        showToast(`Added ${successCount} high-resolution ad(s).`);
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

  const handleDeleteMedia = async (mediaId: string) => {
    if (!window.confirm("Remove this ad from your screen playlist?")) return;
    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
    setSameSelectedMediaIds((prev) => prev.filter((id) => id !== mediaId));
    setPerScreenMediaIds((prev) => {
      const next: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(prev)) next[k] = v.filter((id) => id !== mediaId);
      return next;
    });
    const res = await deleteClientMediaAction(mediaId);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      showToast("Ad removed.");
      void refreshSummaries();
    }
  };

  const handleUpdateDuration = async (mediaId: string, currentDuration: number) => {
    const input = prompt(
      "Set ad display duration in seconds (5 to 60):",
      currentDuration.toString()
    );
    if (!input) return;
    const sec = parseInt(input, 10);
    if (isNaN(sec) || sec < 5 || sec > 60) {
      alert("Please enter a valid duration between 5 and 60 seconds.");
      return;
    }
    setMedia((prev) => prev.map((m) => (m.id === mediaId ? { ...m, duration_sec: sec } : m)));
    await updateMediaDurationAction(mediaId, sec);
    showToast(`Ad duration updated to ${sec}s.`);
  };

  const handleStartSame = async () => {
    if (selectedScreenIds.length === 0) {
      showToast("Please select at least 1 screen.");
      return;
    }
    if (sameSelectedMediaIds.length === 0) {
      showToast("Please select at least 1 ad to play.");
      return;
    }
    setActionLoading(true);
    setScreens((prev) =>
      prev.map((s) =>
        selectedScreenIds.includes(s.id)
          ? { ...s, paused: false, kiosk_active: true, state: "playing" }
          : s
      )
    );
    const res = await controlClientPlaybackAction(selectedScreenIds, "start", {
      mode: "same",
      mediaIds: sameSelectedMediaIds,
    });
    setActionLoading(false);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      showToast(
        `Synced ads started on ${res.count} screen(s). Selected ads will play in sync.`
      );
      void refreshSummaries();
    }
  };

  const handlePlaybackCommand = async (type: "pause" | "resume" | "stop") => {
    if (selectedScreenIds.length === 0) {
      showToast("Please select at least 1 screen.");
      return;
    }
    setActionLoading(true);
    setScreens((prev) =>
      prev.map((s) => {
        if (!selectedScreenIds.includes(s.id)) return s;
        if (type === "resume") return { ...s, paused: false, state: "playing" };
        if (type === "pause") return { ...s, paused: true, state: "paused" };
        return { ...s, paused: false, kiosk_active: false, state: "idle" };
      })
    );
    const res = await controlClientPlaybackAction(selectedScreenIds, type);
    setActionLoading(false);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else if (type === "pause") {
      showToast(`Playback paused on ${res.count} screen(s).`);
    } else if (type === "resume") {
      showToast(`Playback resumed on ${res.count} screen(s).`);
    } else {
      showToast(`Playback stopped on ${res.count} screen(s). Screen unlocked.`);
    }
  };

  const handleSavePerScreen = async (screenId: string) => {
    const ids = perScreenMediaIds[screenId] ?? [];
    if (ids.length === 0) {
      showToast("Select at least 1 ad for this screen.");
      return;
    }
    setSavingScreenId(screenId);
    const res = await savePerScreenAssignmentsAction({ [screenId]: ids });
    setSavingScreenId(null);
    if (res?.error) {
      showToast(`Error: ${res.error}`);
    } else {
      setScreens((prev) =>
        prev.map((s) =>
          s.id === screenId ? { ...s, paused: false, kiosk_active: true, state: "playing" } : s
        )
      );
      showToast("Custom content saved and playing on this screen.");
      void refreshSummaries();
    }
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

  const persistTicker = async (enabled: boolean) => {
    setTickerSaving(true);
    try {
      const res = await fetch("/api/client/ticker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: tickerTarget,
          screenIds: tickerTarget === "selected" ? selectedScreenIds : undefined,
          ticker_enabled: enabled,
          ticker_text: tickerText.slice(0, 300),
          ticker_bg_color: tickerBgColor,
          ticker_text_color: tickerTextColor,
          ticker_speed: tickerSpeed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || "Failed to update ticker.");
      }
      return (data as { updated?: number }).updated ?? 0;
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update ticker.");
      return null;
    } finally {
      setTickerSaving(false);
    }
  };

  const handleSaveTicker = async () => {
    if (isSuspended) return;
    if (tickerTarget === "selected" && selectedScreenIds.length === 0) {
      showToast("Please select at least 1 screen.");
      return;
    }
    const updated = await persistTicker(tickerEnabled);
    if (updated !== null) showToast(`Ticker updated on ${updated} screen(s).`);
  };

  const handleToggleTicker = async () => {
    if (isSuspended) return;
    if (tickerTarget === "selected" && selectedScreenIds.length === 0) {
      showToast("Please select at least 1 screen.");
      return;
    }
    const previous = tickerEnabled;
    const next = !previous;
    setTickerEnabled(next);
    const updated = await persistTicker(next);
    if (updated !== null) {
      showToast(`Ticker ${next ? "enabled" : "disabled"} on ${updated} screen(s).`);
    } else {
      setTickerEnabled(previous);
    }
  };
  const selectedCount = selectedScreenIds.length;

  const summaryPill = (screenId: string) => {
    const s = summaries[screenId];
    if (!s) return "Loading assignment…";
    return s.label;
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white font-sans">
      {isPreview && (
        <div className="bg-amber-500 text-black px-6 py-2.5 text-xs font-bold flex items-center justify-between sticky top-0 z-50 shadow-md">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <span>
              Super Admin Read-Only Preview Mode: Inspecting Client Console for {clientOrg.name}
            </span>
          </div>
          <Link href="/admin" className="underline hover:text-neutral-900 font-black">
            Return to Admin Portal &rarr;
          </Link>
        </div>
      )}

      {isSuspended && (
        <div className="bg-red-950 border-b border-red-800 text-red-200 px-6 py-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>
              ACCOUNT SUSPENDED: Your standee license has been suspended. Ad loops are paused.
            </span>
          </div>
          <span className="text-red-400">Contact your Platform Administrator</span>
        </div>
      )}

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

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-neutral-800 border border-neutral-700 text-white text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-green-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* SECTION 1: SCREENS + PLAYLIST SUMMARY */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
                <Monitor className="w-5 h-5 text-red-500" />
                <span>1. Select Standee Screens</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Choose screens and see exactly what is assigned to each standee. Status refreshes every 10 seconds.
              </p>
            </div>
            {screens.length > 0 && (
              <button
                type="button"
                onClick={selectAllScreens}
                className="text-xs font-semibold text-neutral-400 hover:text-white transition underline cursor-pointer"
              >
                {selectedScreenIds.length === screens.length ? "Deselect All" : "Select All Screens"}
              </button>
            )}
          </div>

          {screens.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-neutral-800 rounded-2xl">
              <Monitor className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-white mb-1">No Standee Screens Paired Yet</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto mb-5">
                Connect your physical standee by generating a 6-character pairing code.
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
                const isOnline = screen.state !== "offline" && isEnrolledDeviceStatus(screen.status);
                const summary = summaries[screen.id];
                return (
                  <div
                    key={screen.id}
                    onClick={() => toggleScreenSelection(screen.id)}
                    className={`relative p-5 rounded-2xl border transition-all cursor-pointer select-none ${
                      isSelected
                        ? "bg-neutral-900 border-red-600/80 shadow-lg shadow-red-600/10"
                        : "bg-neutral-900/40 border-neutral-800 hover:border-neutral-700 opacity-80"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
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
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isOnline ? "bg-green-400 animate-pulse" : "bg-neutral-500"
                          }`}
                        />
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

                    <DeviceConnectivityBadges device={screen} />

                    <div className="mt-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-2">
                      <div className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-neutral-500">
                        Last Screen Preview
                      </div>
                      <div className="flex items-center gap-2">
                        {screen.snapshot_url ? (
                          // Signed URL points at the private Supabase bucket.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={screen.snapshot_url}
                            alt={`Last screen preview for ${screen.name}`}
                            className="h-14 w-24 rounded border border-neutral-700 bg-black object-cover"
                          />
                        ) : (
                          <div className="h-14 w-24 rounded border border-dashed border-neutral-700 bg-black" />
                        )}
                        <span className="text-[10px] leading-tight text-neutral-500">
                          {screen.snapshot_captured_at
                            ? new Date(screen.snapshot_captured_at).toLocaleString()
                            : "Awaiting first snapshot"}
                        </span>
                      </div>
                    </div>

                    <div
                      className="mt-3 flex flex-wrap items-center gap-2"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={displayBusyId === screen.id}
                        onClick={() =>
                          void updateDisplaySetting(screen, {
                            orientation:
                              NEXT_ORIENTATION[screen.orientation ?? "portrait"],
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-950/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-300 transition hover:border-blue-700 hover:text-blue-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        title="Cycle screen orientation"
                      >
                        {displayBusyId === screen.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3 h-3" />
                        )}
                        {ORIENTATION_LABELS[screen.orientation ?? "portrait"]}
                      </button>

                      <button
                        type="button"
                        disabled={displayBusyId === screen.id}
                        onClick={() =>
                          void updateDisplaySetting(screen, {
                            muted: !(screen.muted ?? screen.is_muted ?? true),
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                          screen.muted ?? screen.is_muted ?? true
                            ? "border-neutral-700 bg-neutral-950/70 text-neutral-400 hover:border-amber-700 hover:text-amber-300"
                            : "border-emerald-700/60 bg-emerald-950/30 text-emerald-300 hover:border-emerald-500"
                        }`}
                        title={screen.muted ?? screen.is_muted ?? true ? "Unmute screen" : "Mute screen"}
                      >
                        {screen.muted ?? screen.is_muted ?? true ? (
                          <VolumeX className="w-3 h-3" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                        {screen.muted ?? screen.is_muted ?? true ? "Muted" : "Sound On"}
                      </button>
                    </div>

                    <div className="mt-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          summary?.kind === "synced"
                            ? "bg-emerald-500/10 text-emerald-300 border-emerald-600/40"
                            : summary?.kind === "custom"
                            ? "bg-blue-500/10 text-blue-300 border-blue-600/40"
                            : "bg-neutral-800 text-neutral-300 border-neutral-700"
                        }`}
                        title={summary?.label || "No ads assigned"}
                      >
                        {summaryPill(screen.id)}
                      </span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-neutral-800 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-neutral-500">Live State</span>
                        <span
                          className={`font-bold capitalize ${
                            screen.state === "playing"
                              ? "text-green-400"
                              : screen.state === "syncing"
                              ? "text-blue-400"
                              : screen.state === "paused"
                              ? "text-amber-400"
                              : screen.state === "error"
                              ? "text-red-400"
                              : "text-neutral-400"
                          }`}
                        >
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
          {displayError && (
            <p className="mt-3 text-xs text-red-400">{displayError}</p>
          )}
        </section>

        {/* SECTION 3: UPLOAD & MANAGE ADS */}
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
                {r2UploadEnabled
                  ? "Upload JPG, PNG, WebP, MP4 and MOV (Max 100 MB video / 15 MB image). Images over 500 KB are automatically resized for faster playback; videos stay untouched."
                  : "Upload JPG, PNG, WebP and MP4 (up to 50 MB each). Images over 500 KB are automatically resized for faster playback; MP4 files stay untouched."} New uploads are available for assignment immediately.
              </p>
            </div>
            <div>
              <label
                className={`inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full text-xs font-bold transition shadow-sm border border-neutral-700 ${
                  isSuspended || uploading || storageFull ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                }`}
                title={storageFull ? "Storage limit reached" : "Upload media"}
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin text-red-500" /> : <Plus className="w-4 h-4 text-red-500" />}
                <span>{uploading ? "Uploading Media..." : storageFull ? "Storage Full" : "Upload Photos / Videos"}</span>
                <input
                  type="file"
                  multiple
                  disabled={isSuspended || uploading || storageFull}
                  accept={r2UploadEnabled ? "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.mov" : "image/jpeg,image/png,image/webp,video/mp4"}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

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
                <span className={`font-mono font-bold shrink-0 ${uploadError ? "text-red-400" : "text-white"}`}>
                  {uploadProgress}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${uploadError ? "bg-red-500" : "bg-red-600"}`}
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

          {media.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-neutral-800 rounded-2xl">
              <Upload className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-white mb-1">No Ads in Library Yet</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                Upload your high-resolution banner images or commercial video clips to assign them to screens.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {media.map((ad, idx) => {
                const isUnder1080p = (ad.width && ad.width < 1920) || (ad.height && ad.height < 1080);
                return (
                  <div key={ad.id} className="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm flex flex-col justify-between">
                    <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
                      {ad.type === "video" ? (
                        <video src={ad.url} muted loop autoPlay playsInline className="w-full h-full object-contain" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={ad.url} alt={ad.title} className="w-full h-full object-contain" />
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
                        <h4 className="text-xs font-bold text-white truncate" title={ad.title}>{ad.title}</h4>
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
                        <span className="text-[11px] text-neutral-400 font-mono">Duration: {ad.duration_sec}s</span>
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


        {/* MODE TABS: SAME vs DIFFERENT */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="mb-5">
            <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
              <Play className="w-5 h-5 text-red-500" />
              <span>3. Assign Content to Screens</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              Choose one simple mode: play the same synced ads on selected screens, or give each screen its own content.
            </p>
          </div>

          <div className="inline-flex rounded-2xl border border-neutral-800 bg-neutral-950 p-1 mb-6">
            <button
              type="button"
              onClick={() => setAssignmentMode("same")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                assignmentMode === "same"
                  ? "bg-red-600 text-white shadow"
                  : "text-neutral-300 hover:text-white"
              }`}
            >
              Same Content on Selected Screens
            </button>
            <button
              type="button"
              onClick={() => setAssignmentMode("different")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                assignmentMode === "different"
                  ? "bg-red-600 text-white shadow"
                  : "text-neutral-300 hover:text-white"
              }`}
            >
              Different Content per Screen
            </button>
          </div>

          {assignmentMode === "same" ? (
            <div className="space-y-4">
              <p className="text-xs text-neutral-400">
                Tick one or more screens above, choose which ads to include (all selected by default), then start synced playback.
              </p>
              {media.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-neutral-800 rounded-2xl text-sm text-neutral-400">
                  Upload ads below first, then select them here.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {media.map((ad) => {
                    const checked = sameSelectedMediaIds.includes(ad.id);
                    return (
                      <button
                        key={ad.id}
                        type="button"
                        onClick={() => toggleSameMedia(ad.id)}
                        className={`text-left rounded-2xl border overflow-hidden transition cursor-pointer ${
                          checked
                            ? "border-red-500 bg-neutral-950"
                            : "border-neutral-800 bg-neutral-950/60 hover:border-neutral-700"
                        }`}
                      >
                        <div className="aspect-video bg-black flex items-center justify-center overflow-hidden relative">
                          {ad.type === "video" ? (
                            <video src={ad.url} muted className="w-full h-full object-contain" />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={ad.url} alt={ad.title} className="w-full h-full object-contain" />
                          )}
                          <div className="absolute top-2 left-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              readOnly
                              className="w-4 h-4 rounded text-red-600 border-neutral-700 bg-neutral-950"
                            />
                          </div>
                        </div>
                        <div className="p-3">
                          <div className="text-xs font-bold text-white truncate">{ad.title}</div>
                          <div className="text-[11px] text-neutral-400 mt-0.5">
                            {ad.type} • {ad.duration_sec}s
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={
                    isSuspended ||
                    actionLoading ||
                    selectedCount === 0 ||
                    sameSelectedMediaIds.length === 0
                  }
                  onClick={handleStartSame}
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-full font-headline font-black text-xs uppercase tracking-wider transition shadow-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
                  <span>Start Ads on Selected Screens (Synced)</span>
                </button>
                <button
                  type="button"
                  disabled={isSuspended || actionLoading || selectedCount === 0}
                  onClick={() => handlePlaybackCommand("pause")}
                  className="inline-flex items-center gap-2 px-4 py-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full font-bold text-xs uppercase tracking-wider transition border border-neutral-700 cursor-pointer disabled:opacity-50"
                >
                  <Pause className="w-3.5 h-3.5" /> <span>Pause</span>
                </button>
                <button
                  type="button"
                  disabled={isSuspended || actionLoading || selectedCount === 0}
                  onClick={() => handlePlaybackCommand("resume")}
                  className="inline-flex items-center gap-2 px-4 py-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full font-bold text-xs uppercase tracking-wider transition border border-neutral-700 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-white" /> <span>Resume</span>
                </button>
                <button
                  type="button"
                  disabled={isSuspended || actionLoading || selectedCount === 0}
                  onClick={() => handlePlaybackCommand("stop")}
                  className="inline-flex items-center gap-2 px-4 py-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full font-bold text-xs uppercase tracking-wider transition border border-neutral-700 cursor-pointer disabled:opacity-50"
                >
                  <Square className="w-3.5 h-3.5" /> <span>Stop &amp; Exit Kiosk</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-neutral-400">
                Give each standee its own ads. Pick content per screen, copy from another screen if helpful, then save &amp; play.
              </p>
              {screens.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-neutral-800 rounded-2xl text-sm text-neutral-400">
                  Pair a screen first to assign custom content.
                </div>
              ) : (
                <div className="space-y-4">
                  {screens.map((screen) => {
                    const current = perScreenMediaIds[screen.id] ?? [];
                    const isOnline = screen.state !== "offline" && isEnrolledDeviceStatus(screen.status);
                    return (
                      <div key={screen.id} className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 sm:p-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white">{screen.name}</span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  isOnline
                                    ? "bg-green-500/20 text-green-400 border border-green-500/30"
                                    : "bg-neutral-800 text-neutral-400 border border-neutral-700"
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? "bg-green-400" : "bg-neutral-500"}`} />
                                {isOnline ? "Online" : "Offline"}
                              </span>
                            </div>
                            <div className="mt-1">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border bg-neutral-800 text-neutral-200 border-neutral-700">
                                {summaryPill(screen.id)}
                              </span>
                            </div>
                            <DeviceConnectivityBadges device={screen} compact />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex items-center gap-1.5 text-xs text-neutral-400">
                              <Copy className="w-3.5 h-3.5" />
                              <select
                                className="bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-white"
                                defaultValue=""
                                onChange={(e) => {
                                  copyFromScreen(screen.id, e.target.value);
                                  e.currentTarget.value = "";
                                }}
                              >
                                <option value="">Copy from another screen…</option>
                                {screens
                                  .filter((s) => s.id !== screen.id)
                                  .map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.name}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              disabled={isSuspended || savingScreenId === screen.id || current.length === 0}
                              onClick={() => handleSavePerScreen(screen.id)}
                              className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {savingScreenId === screen.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-white" />
                              )}
                              <span>Save &amp; Play on This Screen</span>
                            </button>
                          </div>
                        </div>

                        {media.length === 0 ? (
                          <div className="text-xs text-neutral-400">Upload ads first to assign them.</div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                            {media.map((ad) => {
                              const checked = current.includes(ad.id);
                              return (
                                <button
                                  key={ad.id}
                                  type="button"
                                  onClick={() => togglePerScreenMedia(screen.id, ad.id)}
                                  className={`text-left rounded-xl border overflow-hidden transition cursor-pointer ${
                                    checked
                                      ? "border-red-500 bg-neutral-900"
                                      : "border-neutral-800 bg-neutral-900/50 hover:border-neutral-700"
                                  }`}
                                >
                                  <div className="aspect-video bg-black flex items-center justify-center overflow-hidden relative">
                                    {ad.type === "video" ? (
                                      <video src={ad.url} muted className="w-full h-full object-contain" />
                                    ) : (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img src={ad.url} alt={ad.title} className="w-full h-full object-contain" />
                                    )}
                                    <div className="absolute top-1.5 left-1.5">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        readOnly
                                        className="w-3.5 h-3.5 rounded text-red-600 border-neutral-700 bg-neutral-950"
                                      />
                                    </div>
                                  </div>
                                  <div className="p-2">
                                    <div className="text-[11px] font-semibold text-white truncate">{ad.title}</div>
                                    <div className="text-[10px] text-neutral-400">{ad.duration_sec}s</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* LIVE SCROLLING TICKER BAR */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
                <span className="inline-flex w-5 h-5 items-center justify-center rounded bg-red-500/20 text-red-400 text-[10px] font-black">T</span>
                <span>Live Scrolling Ticker Bar</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Show a scrolling announcement bar at the bottom of selected standee screens. Use <span className="font-mono">•</span> separators for multiple messages.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleTicker()}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                tickerEnabled
                  ? "bg-green-500/15 text-green-300 border-green-600/40"
                  : "bg-neutral-800 text-neutral-300 border-neutral-700"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${tickerEnabled ? "bg-green-400" : "bg-neutral-500"}`} />
              {tickerEnabled ? "Enabled" : "Disabled"}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Announcement text</label>
                <textarea
                  value={tickerText}
                  onChange={(e) => setTickerText(e.target.value.slice(0, 300))}
                  rows={4}
                  placeholder="Welcome to AdScreen • Today&apos;s offers available now • Visit the front desk for details"
                  className="w-full rounded-2xl bg-neutral-950 border border-neutral-800 px-4 py-3 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:ring-2 focus:ring-red-600/40"
                />
                <div className="mt-1 text-[11px] text-neutral-500 flex items-center justify-between">
                  <span>Supports <span className="font-mono text-neutral-300">•</span> separators. Max 300 characters.</span>
                  <span className={tickerText.length >= 300 ? "text-amber-400" : ""}>{tickerText.length}/300</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-2">Target</label>
                <div className="inline-flex rounded-2xl border border-neutral-800 bg-neutral-950 p-1">
                  <button
                    type="button"
                    onClick={() => setTickerTarget("selected")}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${tickerTarget === "selected" ? "bg-red-600 text-white" : "text-neutral-300 hover:text-white"}`}
                  >
                    Selected Screens ({selectedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTickerTarget("all")}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${tickerTarget === "all" ? "bg-red-600 text-white" : "text-neutral-300 hover:text-white"}`}
                  >
                    All Screens ({screens.length})
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-2">Color presets</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Dark Slate", bg: "#0F172A", fg: "#FFFFFF" },
                    { label: "Crimson Red", bg: "#991B1B", fg: "#FFFFFF" },
                    { label: "Gold / Black", bg: "#F59E0B", fg: "#111827" },
                    { label: "Royal Blue", bg: "#1D4ED8", fg: "#FFFFFF" },
                  ].map((preset) => {
                    const active = tickerBgColor.toUpperCase() === preset.bg.toUpperCase() && tickerTextColor.toUpperCase() === preset.fg.toUpperCase();
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => { setTickerBgColor(preset.bg); setTickerTextColor(preset.fg); }}
                        className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${active ? "border-red-500 ring-1 ring-red-500/40" : "border-neutral-800 hover:border-neutral-700"}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 rounded-md border border-white/10" style={{ backgroundColor: preset.bg }} />
                          <span className="text-xs font-semibold text-white">{preset.label}</span>
                        </div>
                        <div className="mt-1 text-[10px] text-neutral-400 font-mono">{preset.bg} / {preset.fg}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-2">Speed</label>
                <div className="inline-flex rounded-2xl border border-neutral-800 bg-neutral-950 p-1">
                  {(["slow", "normal", "fast"] as const).map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => setTickerSpeed(speed)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition cursor-pointer ${tickerSpeed === speed ? "bg-red-600 text-white" : "text-neutral-300 hover:text-white"}`}
                    >
                      {speed}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-3">
                <div className="text-[11px] text-neutral-400 mb-2">Preview</div>
                <div className="h-11 rounded-xl overflow-hidden flex items-center px-3" style={{ backgroundColor: tickerBgColor, color: tickerTextColor }}>
                  <div className="whitespace-nowrap text-sm font-semibold truncate">
                    {tickerText.trim() || "Your announcement will scroll here..."}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isSuspended || tickerSaving || (tickerTarget === "selected" && selectedCount === 0)}
              onClick={handleSaveTicker}
              className="inline-flex items-center gap-2.5 px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-full font-headline font-black text-xs uppercase tracking-wider transition shadow-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tickerSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Save &amp; Update Ticker</span>
            </button>
            <span className="text-xs text-neutral-400">
              {tickerTarget === "selected"
                ? "Applies to the screens selected in section 1."
                : "Applies to every screen in this client account."}
            </span>
          </div>
        </section>
        {/* SECTION 4: PROOF OF PLAY */}
        <ProofOfPlayCard
          endpoint="/api/client/analytics"
          screens={screens.map((screen) => ({ id: screen.id, name: screen.name }))}
        />

        {/* SECTION 5: PLAN & ACCOUNT */}
        <section className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-headline font-black text-xl uppercase tracking-tight text-white flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-red-500" />
                <span>5. Plan, Usage &amp; Account Details</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">Your commercial plan, hard quotas, and active organization profile.</p>
            </div>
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold">Current Plan</p>
                  <h3 className="font-headline font-black text-2xl text-white capitalize mt-0.5">{clientOrg.plan}</h3>
                </div>
                <div className="w-11 h-11 rounded-xl bg-red-950/60 border border-red-800 text-red-500 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-400 flex items-center gap-1.5"><Monitor className="w-3.5 h-3.5" /> Screens</span>
                    <span className="font-mono font-bold text-white">{screens.length} / {clientOrg.screen_limit}</span>
                  </div>
                  <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${screenUsedPct >= 100 ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${screenUsedPct}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-400 flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5" /> Storage</span>
                    <span className="font-mono font-bold text-white">{formatBytes(storageUsedBytes)} / {formatBytes(maxStorageBytes)}</span>
                  </div>
                  <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${storageUsedPct >= 100 ? "bg-red-500" : "bg-blue-500"}`} style={{ width: `${storageUsedPct}%` }} />
                  </div>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60 text-xs">
                  <span className="text-neutral-400">Media Library</span>
                  <span className="font-bold text-white">{media.length} Active Files</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-neutral-800/60 text-xs">
                  <span className="text-neutral-400">Plan Expiry Date</span>
                  <span className="font-mono font-bold text-neutral-200">{formatPlanDate(clientOrg.plan_expiry_date)}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 text-xs">
                  <span className="text-neutral-400">Screen Security Kiosk</span>
                  <span className="text-neutral-300 font-bold flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> Screen Pinning Off (Fullscreen Mode)</span>
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-800">
                <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-2">Change Plan</p>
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
                        <span className="inline-flex items-center gap-1.5 justify-center"><Loader2 className="w-3 h-3 animate-spin" /> Starting...</span>
                      ) : (
                        plan
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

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
                  <span className="font-bold text-white truncate max-w-[60%]" title={clientEmail}>{clientEmail}</span>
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
                  <span className="font-bold text-white">{screens.length} / {clientOrg.screen_limit} Allowed</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-neutral-400">Plan Renewal</span>
                  <span className="font-mono font-bold text-neutral-200">{formatPlanDate(clientOrg.plan_expiry_date)}</span>
                </div>
              </div>
              {isSuspended && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-[11px] text-red-300">
                  Your account is suspended. Contact your platform administrator to reactivate.
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {showHelp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowHelp(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-7 max-w-4xl w-full shadow-2xl relative max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="absolute top-4 right-4 sm:top-5 sm:right-5 text-neutral-400 hover:text-white transition cursor-pointer z-10"
              aria-label="Close help"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="pr-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-red-700/40 bg-red-950/40 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-red-300 mb-4">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Help &amp; Setup Guide</span>
              </div>
              <h3 className="font-headline font-black text-xl sm:text-2xl uppercase tracking-tight text-white mb-2">User Manual &amp; Video Guide</h3>
              <p className="text-sm text-neutral-400 mb-5 max-w-2xl">
                Follow the 6-step setup, watch the walkthrough, or open the full printable manual for Wi-Fi setup, APK install, pairing, uploads, ticker, proof-of-play, and troubleshooting.
              </p>
              <div className="flex flex-wrap gap-2 mb-6">
                <Link href="/manual" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition">
                  <BookOpen className="w-4 h-4" />
                  <span>Open Full Manual</span>
                </Link>
                <Link href="/download" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-bold transition">
                  <Monitor className="w-4 h-4" />
                  <span>Download APK</span>
                </Link>
              </div>
            </div>
            <TutorialVideoPlayer
              videoSrc={hasTutorialVideo ? "/tutorials/adscreen-tutorial.mp4" : null}
              className="mt-2"
            />
          </div>
        </div>
      )}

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
            <h3 className="font-headline font-black text-xl uppercase tracking-tight text-white mb-2">Pair Standee Screen</h3>
            <p className="text-xs text-neutral-400 mb-6 leading-relaxed">
              Launch the AdScreen Standee App on your physical screen and enter this one-time 6-character pairing code:
            </p>
            {generatingCode ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
                <span className="text-xs text-neutral-400">Generating secure one-time code...</span>
              </div>
            ) : pairError ? (
              <div className="p-4 rounded-2xl bg-red-950/60 border border-red-800 text-xs text-red-300 mb-4">{pairError}</div>
            ) : pairingCode ? (
              <div className="space-y-4">
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6">
                  <span className="text-[10px] text-neutral-500 uppercase tracking-widest block mb-2 font-mono">One-Time Pairing Code</span>
                  <div className="font-mono font-black text-3xl sm:text-4xl text-white tracking-widest selection:bg-red-500">{pairingCode}</div>
                  <span className="text-[11px] text-amber-400 font-mono mt-3 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Valid for 10 minutes</span>
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400">
                  Once entered on the screen, the display will connect to your portal automatically.
                </p>
              </div>
            ) : null}
            <div className="pt-6 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setShowPairModal(false)} className="px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full text-xs font-bold cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
