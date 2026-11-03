"use client";

import { useState, useRef } from "react";
import { getSignedUploadUrl, finalizeMediaUpload } from "@/app/media/actions";
import {
  UploadCloud,
  Loader2,
  AlertCircle,
  CheckCircle,
  FileVideo,
  FileImage,
  Smartphone,
  Tv,
} from "lucide-react";

interface MediaUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: { id: string; name: string }[];
}

export function MediaUploadModal({ isOpen, onClose, categories }: MediaUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setError(null);
    setSuccess(false);

    // Validate size (50MB max)
    if (selected.size > 52428800) {
      setError("File 50MB limit se badi hai. Kripya 50MB ke andar 4K/Full HD video ya image choose karein.");
      return;
    }

    setFile(selected);
    if (!title) {
      setTitle(selected.name.replace(/\.[^/.]+$/, ""));
    }
  }

  async function handleUpload() {
    if (!file) return;

    setError(null);
    setProgress(10);
    setStatusText("Requesting signed upload URL...");

    try {
      // 1. Request signed upload URL from server
      const signedRes = await getSignedUploadUrl(file.name, file.type, file.size);
      if (signedRes.error || !signedRes.data) {
        throw new Error(signedRes.error || "Failed to obtain upload authorization");
      }

      const { uploadUrl, storagePath } = signedRes.data;

      // 2. Direct-to-storage upload via PUT
      setProgress(40);
      setStatusText("Uploading high-resolution file to cloud storage...");

      const uploadHttpRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type,
        },
        body: file,
      });

      if (!uploadHttpRes.ok) {
        throw new Error(`Upload failed with HTTP ${uploadHttpRes.status}`);
      }

      // 3. Finalize metadata in database
      setProgress(85);
      setStatusText("Verifying checksum & registering media...");

      const finalizeRes = await finalizeMediaUpload({
        title,
        storagePath,
        mimeType: file.type,
        sizeBytes: file.size,
        categoryId: categoryId || undefined,
      });

      if (finalizeRes.error) {
        throw new Error(finalizeRes.error);
      }

      setProgress(100);
      setStatusText("Creative successfully uploaded!");
      setSuccess(true);

      setTimeout(() => {
        onClose();
        setFile(null);
        setTitle("");
        setProgress(null);
        setSuccess(false);
      }, 1200);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Upload error";
      setError(message);
      setProgress(null);
      setStatusText("");
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-teal-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-ivory-300">
        <div className="flex items-center justify-between pb-4 border-b border-ivory-200 mb-5">
          <div>
            <h3 className="text-base font-bold text-teal-950">Upload Ad Creative</h3>
            <p className="text-[11px] text-stone-500">
              High-resolution video (MP4) ya static image (JPG, PNG, WebP)
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 text-sm font-bold p-1 rounded-lg hover:bg-ivory-100"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-coral-50 border border-coral-200 flex items-start gap-2 text-xs text-coral-800">
            <AlertCircle className="w-4 h-4 text-coral-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800 font-semibold">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Creative upload ho chuka hai aur playlists ke liye ready hai!</span>
          </div>
        )}

        {/* Resolution Guidance Box */}
        <div className="mb-4 p-3 rounded-xl bg-ivory-100 border border-ivory-300 text-xs text-stone-700 space-y-1.5">
          <div className="font-bold text-teal-950 flex items-center gap-1.5">
            <span>Recommended High-Resolution Formats:</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 text-stone-600">
              <Smartphone className="w-3.5 h-3.5 text-coral-500 shrink-0" />
              <span><strong>Standee (9:16):</strong> 1080x1920 (FHD) / 2160x3840 (4K)</span>
            </div>
            <div className="flex items-center gap-1.5 text-stone-600">
              <Tv className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span><strong>TV (16:9):</strong> 1920x1080 (FHD) / 3840x2160 (4K)</span>
            </div>
          </div>
        </div>

        {!file ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-ivory-300 hover:border-coral-400 rounded-2xl p-8 text-center cursor-pointer bg-ivory-50/60 hover:bg-ivory-50 transition-all mb-4"
          >
            <div className="w-12 h-12 rounded-xl bg-white border border-ivory-200 text-coral-500 flex items-center justify-center mx-auto mb-3 shadow-sm">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div className="text-xs font-bold text-teal-950">Click or drag &amp; drop video or poster image</div>
            <p className="text-[11px] text-stone-500 mt-1">
              Supports MP4 (H.264), WebM, JPEG, PNG, WebP (Max 50MB)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>
        ) : (
          <div className="space-y-4 mb-5">
            <div className="p-3.5 rounded-xl bg-ivory-100 border border-ivory-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                {file.type.startsWith("video/") ? (
                  <FileVideo className="w-6 h-6 text-teal-800 shrink-0" />
                ) : (
                  <FileImage className="w-6 h-6 text-coral-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-teal-950 truncate">{file.name}</div>
                  <div className="text-[10px] text-stone-500 font-medium">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="text-xs font-bold text-coral-600 hover:underline"
              >
                Change
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-teal-950 mb-1">Creative Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Summer Sale 2026 Promo Video"
                className="w-full px-3 py-2 text-xs bg-white border border-ivory-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900 shadow-sm"
              />
            </div>

            {categories.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-teal-950 mb-1">Category (Optional)</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-ivory-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900 shadow-sm"
                >
                  <option value="">No Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {progress !== null && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-[11px] font-semibold text-teal-950">
                  <span>{statusText}</span>
                  <span>{progress}%</span>
                </div>
                <div className="w-full h-2 bg-ivory-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-coral-500 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-4 border-t border-ivory-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-ivory-100 rounded-xl transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!file || progress !== null}
            onClick={handleUpload}
            className="px-5 py-2 bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold rounded-xl shadow-md shadow-coral-500/20 disabled:opacity-50 transition flex items-center gap-1.5"
          >
            {progress !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Upload &amp; Save to Library</span>
          </button>
        </div>
      </div>
    </div>
  );
}
