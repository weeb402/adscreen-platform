"use client";

import { useState, useRef } from "react";
import { getSignedUploadUrl, finalizeMediaUpload, removeMediaFromStandeeLoop } from "@/app/media/actions";
import { addPlaylistItem } from "@/app/playlists/actions";
import { toggleScreenPlayback } from "@/app/devices/actions";
import {
  Upload,
  Play,
  Pause,
  Monitor,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  ExternalLink,
  Layers,
  Image as ImageIcon,
  Video as VideoIcon,
  Eye,
  X,
  Clock,
} from "lucide-react";

interface MediaItem {
  id: string;
  title: string;
  type: string;
  storage_path: string;
  preview_url?: string;
  duration_ms?: number | null;
  created_at?: string;
}

interface StandeeQuickUploadProps {
  initialMedia: MediaItem[];
  defaultPlaylistId?: string;
  screenPaused?: boolean;
}

export function StandeeQuickUpload({
  initialMedia = [],
  defaultPlaylistId,
  screenPaused = false,
}: StandeeQuickUploadProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [mediaList, setMediaList] = useState<MediaItem[]>(initialMedia);
  const [isPaused, setIsPaused] = useState(screenPaused);
  const [previewModalMedia, setPreviewModalMedia] = useState<MediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle selecting up to 10 files
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setError(null);
    setSuccessMessage(null);

    if (files.length > 10) {
      setError("Please select at most 10 files at a time.");
      return;
    }

    // Validate size (max 50MB per file)
    for (const f of files) {
      if (f.size > 52428800) {
        setError(`File "${f.name}" exceeds 50MB limit.`);
        return;
      }
    }

    setSelectedFiles(files);
  }

  // Upload all selected files (up to 10) and automatically add to active standee loop
  async function handleBatchUpload() {
    if (!selectedFiles.length) return;

    setUploading(true);
    setError(null);
    setSuccessMessage(null);
    setUploadProgress(5);

    try {
      const newlyAdded: MediaItem[] = [];

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const stepPct = Math.round(((i + 1) / selectedFiles.length) * 85);
        setUploadProgress(stepPct);
        setStatusMessage(`Uploading file ${i + 1} of ${selectedFiles.length}: ${file.name}...`);

        // 1. Get signed upload URL
        const signedRes = await getSignedUploadUrl(file.name, file.type, file.size);
        if (signedRes.error || !signedRes.data) {
          throw new Error(signedRes.error || `Failed to get upload authorization for ${file.name}`);
        }

        const { uploadUrl, storagePath } = signedRes.data;

        // 2. Direct upload to storage
        const putRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        });

        if (!putRes.ok) {
          throw new Error(`Upload of ${file.name} failed with status ${putRes.status}`);
        }

        // 3. Register media in database
        const isVideo = file.type.startsWith("video/");
        const finalizeRes = await finalizeMediaUpload({
          title: file.name.replace(/\.[^/.]+$/, ""),
          storagePath,
          mimeType: file.type,
          sizeBytes: file.size,
          durationMs: isVideo ? 15000 : 10000,
        });

        if (finalizeRes.error || !finalizeRes.data) {
          throw new Error(finalizeRes.error || `Failed to save ${file.name}`);
        }

        const asset = finalizeRes.data;

        // 4. If playlist exists, automatically add it into the active standee loop
        if (defaultPlaylistId) {
          await addPlaylistItem({
            playlistId: defaultPlaylistId,
            mediaId: asset.id,
            durationSeconds: isVideo ? 15 : 10,
            fit: "contain",
          });
        }

        newlyAdded.push({
          ...asset,
          preview_url: URL.createObjectURL(file),
        });
      }

      setUploadProgress(100);
      setStatusMessage("All files uploaded and looping on your standee!");
      setSuccessMessage(`Successfully uploaded ${newlyAdded.length} creative(s). Loop updated!`);
      setMediaList((prev) => [...newlyAdded, ...prev]);
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload error. Please try again.";
      setError(msg);
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteMedia(id: string) {
    if (!confirm("Remove this ad from the active standee loop?")) return;
    setMediaList((prev) => prev.filter((item) => item.id !== id));
    try {
      await removeMediaFromStandeeLoop(id, defaultPlaylistId);
      setSuccessMessage("Creative removed from active standee loop.");
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (e) {
      console.error("Failed to delete media:", e);
    }
  }

  async function togglePause() {
    const nextState = !isPaused;
    setIsPaused(nextState);
    try {
      await toggleScreenPlayback(nextState);
    } catch (err) {
      console.error("Failed to sync pause state:", err);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-6">
      {/* Top Banner: Standee Status & One-Click Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-100">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
            Client Standee &amp; Ad Management
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Upload up to 10 images or videos at once. They will play in a continuous loop on your screen until paused.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePause}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition-all shadow-sm ${
              isPaused
                ? "bg-green-600 hover:bg-green-700 text-white"
                : "bg-neutral-900 hover:bg-neutral-800 text-white"
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{isPaused ? "Resume Screen Loop" : "Pause Screen Loop"}</span>
          </button>

          <a
            href="/player"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-neutral-300 hover:border-neutral-900 text-neutral-900 text-xs font-bold transition bg-white shadow-sm"
          >
            <Monitor className="w-3.5 h-3.5 text-red-600" />
            <span>Launch Web Player</span>
            <ExternalLink className="w-3 h-3 text-neutral-400" />
          </a>
        </div>
      </div>

      {/* Uploader Box */}
      <div className="bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-300 p-6 sm:p-8 text-center hover:border-red-500 transition-colors">
        <input
          ref={fileInputRef}
          type="file"
          id="batch-upload-input"
          multiple
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
          onChange={handleFileChange}
          className="hidden"
          disabled={uploading}
        />

        <div className="max-w-md mx-auto space-y-3">
          <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto">
            <Upload className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-neutral-900">
            Select Images or Videos to Add to Screen
          </h3>
          <p className="text-xs text-neutral-500">
            Upload up to <strong>10 creatives at once</strong> (JPG, PNG, WebP or MP4 up to 50MB each).
            Ideal for 9:16 vertical standees and 16:9 displays.
          </p>

          <label
            htmlFor="batch-upload-input"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer transition shadow-md hover:shadow-lg"
          >
            <span>Browse Files (Select up to 10)</span>
          </label>
        </div>
      </div>

      {/* Selected Files Preview List */}
      {selectedFiles.length > 0 && (
        <div className="bg-neutral-50 rounded-xl p-4 border border-neutral-200 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-neutral-900">
              {selectedFiles.length} file(s) selected ready to upload:
            </span>
            <button
              type="button"
              onClick={() => setSelectedFiles([])}
              className="text-neutral-500 hover:text-red-600 font-semibold"
            >
              Clear
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {selectedFiles.map((file, idx) => {
              const isVid = file.type.startsWith("video/");
              return (
                <div
                  key={idx}
                  className="bg-white rounded-lg p-2.5 border border-neutral-200 text-left text-xs truncate flex items-center gap-2"
                >
                  {isVid ? (
                    <VideoIcon className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                  <span className="truncate font-medium">{file.name}</span>
                </div>
              );
            })}
          </div>

          {/* Upload Button */}
          <button
            type="button"
            onClick={handleBatchUpload}
            disabled={uploading}
            className="w-full py-3.5 px-6 rounded-full font-bold text-sm bg-red-600 hover:bg-red-700 text-white transition flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{statusMessage || "Uploading to Screen..."}</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>Upload &amp; Start Playing on Standee Now</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Progress & Messages */}
      {uploading && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-neutral-600">
            <span>{statusMessage}</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-600 transition-all duration-300 rounded-full"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-green-700 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Currently Looping Ads Grid */}
      <div className="pt-4 border-t border-neutral-100">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-neutral-700" />
            <h3 className="font-bold text-sm text-neutral-900">
              Active Ads Running on Standee ({mediaList.length})
            </h3>
          </div>
        </div>

        {mediaList.length === 0 ? (
          <div className="text-center py-10 bg-neutral-50 rounded-xl text-xs text-neutral-500">
            No ads uploaded yet. Upload up to 10 images/videos above to begin continuous loop playback.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {mediaList.map((item, idx) => {
              const isVid = item.type === "video";
              return (
                <div
                  key={item.id || idx}
                  className="bg-white rounded-2xl p-3 border border-neutral-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group relative"
                >
                  {/* Digital Standee Kiosk Screen Mockup */}
                  <div className="relative aspect-[9/16] w-full rounded-2xl bg-neutral-950 border-[2.5px] border-neutral-800 shadow-[0_6px_20px_rgba(0,0,0,0.12)] overflow-hidden flex items-center justify-center group/screen">
                    {/* Live Slide Badge */}
                    <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/80 backdrop-blur-md border border-white/10 text-white text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                      <span>Slide #{idx + 1}</span>
                    </div>

                    {/* Actions: Fullscreen preview & Delete button on hover */}
                    <div className="absolute top-2 right-2 z-10 flex items-center gap-1 opacity-0 group-hover/screen:opacity-100 transition-all">
                      <button
                        type="button"
                        onClick={() => setPreviewModalMedia(item)}
                        className="p-1.5 rounded-full bg-black/80 hover:bg-neutral-800 text-white transition shadow-md"
                        title="View fullscreen mockup"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMedia(item.id)}
                        className="p-1.5 rounded-full bg-black/80 hover:bg-[#D60002] text-white transition shadow-md"
                        title="Remove from standee loop"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Format / Duration Badge */}
                    <div className="absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-full bg-black/80 backdrop-blur-md border border-white/10 text-white text-[9px] font-bold flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5 text-neutral-300" />
                      <span>{isVid ? "MP4 • 15s" : "Image • 10s"}</span>
                    </div>

                    {/* Real Media Preview with Dual Layer (Ambient Blurred Backdrop + Sharp Contain) */}
                    {item.preview_url ? (
                      <>
                        {/* Ambient backdrop so any ratio fills the standee frame smoothly */}
                        {isVid ? (
                          <video
                            src={item.preview_url}
                            muted
                            playsInline
                            autoPlay
                            loop
                            className="absolute inset-0 w-full h-full object-cover blur-md opacity-35 scale-110 select-none pointer-events-none"
                          />
                        ) : (
                          <img
                            src={item.preview_url}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover blur-md opacity-35 scale-110 select-none pointer-events-none"
                          />
                        )}

                        {/* Sharp Foreground Creative */}
                        {isVid ? (
                          <video
                            src={item.preview_url}
                            muted
                            playsInline
                            autoPlay
                            loop
                            className="relative z-[1] w-full h-full object-contain select-none pointer-events-none transition-transform duration-300 group-hover/screen:scale-102"
                          />
                        ) : (
                          <img
                            src={item.preview_url}
                            alt={item.title}
                            className="relative z-[1] w-full h-full object-contain select-none pointer-events-none transition-transform duration-300 group-hover/screen:scale-102"
                            loading="lazy"
                          />
                        )}

                        {/* Screen Gloss / Sheen */}
                        <div className="absolute inset-0 z-[2] bg-gradient-to-tr from-transparent via-white/[0.03] to-white/[0.08] pointer-events-none" />
                      </>
                    ) : (
                      /* Stylized Standee Graphic when URL is loading */
                      <div className="flex flex-col items-center justify-center p-3 text-center w-full h-full bg-gradient-to-b from-neutral-800 via-neutral-900 to-black">
                        <div className="w-12 h-12 rounded-2xl bg-red-600/10 border border-red-500/20 text-[#D60002] flex items-center justify-center mb-2 shadow-inner">
                          {isVid ? <VideoIcon className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                        </div>
                        <span className="text-[11px] font-bold text-white truncate max-w-[120px]">
                          {item.title}
                        </span>
                        <span className="text-[9px] text-neutral-400 mt-1">
                          {isVid ? "1080p Video" : "Vertical Creative"}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Standee Base / Pillar & Foot */}
                  <div className="flex flex-col items-center mt-2">
                    <div className="w-6 h-1.5 bg-neutral-300 rounded-xs shadow-inner" />
                    <div className="w-14 h-1 bg-gradient-to-r from-neutral-300 via-neutral-100 to-neutral-400 rounded-full shadow-sm border border-neutral-300/80" />
                  </div>

                  {/* Title & Loop Status */}
                  <div className="mt-2.5 text-center">
                    <div className="font-bold text-xs text-neutral-900 truncate" title={item.title}>
                      {item.title}
                    </div>
                    <div className="text-[10px] text-emerald-600 font-semibold mt-0.5 flex items-center justify-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Broadcasting on Screen</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Standee Fullscreen Simulation Modal */}
      {previewModalMedia && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in"
          onClick={() => setPreviewModalMedia(null)}
        >
          <div
            className="relative max-w-sm w-full bg-neutral-900 rounded-3xl p-5 border border-neutral-700 shadow-2xl flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full mb-3 text-white">
              <div>
                <h4 className="font-bold text-sm truncate max-w-[200px]">
                  {previewModalMedia.title}
                </h4>
                <span className="text-[11px] text-neutral-400">
                  Digital Kiosk Live Standee Simulation (9:16)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalMedia(null)}
                className="p-1.5 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Realistic 9:16 Standee Frame */}
            <div className="relative aspect-[9/16] w-full max-h-[70vh] rounded-2xl bg-black border-[4px] border-neutral-700 shadow-2xl overflow-hidden flex items-center justify-center">
              {previewModalMedia.preview_url && (
                previewModalMedia.type === "video" ? (
                  <video
                    src={previewModalMedia.preview_url}
                    controls
                    autoPlay
                    loop
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <img
                    src={previewModalMedia.preview_url}
                    alt={previewModalMedia.title}
                    className="w-full h-full object-contain"
                  />
                )
              )}
            </div>

            {/* Kiosk Stand graphic */}
            <div className="flex flex-col items-center mt-3 w-full">
              <div className="w-10 h-3 bg-neutral-600 rounded-xs" />
              <div className="w-32 h-2.5 bg-gradient-to-r from-neutral-600 via-neutral-400 to-neutral-700 rounded-full shadow-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
