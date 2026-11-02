"use client";

import { useState, useRef } from "react";
import { getSignedUploadUrl, finalizeMediaUpload } from "@/app/media/actions";
import { UploadCloud, Loader2, AlertCircle, CheckCircle, FileVideo, FileImage } from "lucide-react";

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
      setError("File exceeds maximum allowed size of 50MB.");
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
    setStatusText("Requesting secure upload authorization...");

    try {
      // 1. Request signed upload URL from server
      const signedRes = await getSignedUploadUrl(file.name, file.type, file.size);
      if (signedRes.error || !signedRes.data) {
        throw new Error(signedRes.error || "Failed to obtain upload authorization");
      }

      const { uploadUrl, storagePath } = signedRes.data;

      // 2. Direct-to-storage upload via PUT
      setProgress(40);
      setStatusText("Uploading asset to storage...");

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
      setStatusText("Verifying checksum & recording media metadata...");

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
      setStatusText("Upload complete!");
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
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
          <h3 className="text-sm font-bold text-slate-900">Upload Media Asset</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-xs font-semibold"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Media successfully registered and ready for playlists!</span>
          </div>
        )}

        {!file ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-xl p-8 text-center cursor-pointer bg-slate-50/50 hover:bg-slate-50 transition-all mb-4"
          >
            <UploadCloud className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <div className="text-xs font-bold text-slate-800">Click or drag & drop media file</div>
            <p className="text-[11px] text-slate-400 mt-1">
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
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                {file.type.startsWith("video/") ? (
                  <FileVideo className="w-5 h-5 text-indigo-600 shrink-0" />
                ) : (
                  <FileImage className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{file.name}</div>
                  <div className="text-[10px] text-slate-500">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="text-[11px] font-semibold text-rose-600 hover:underline"
              >
                Change
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Asset Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Descriptive title"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {categories.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category (Optional)</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                <div className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>{statusText}</span>
                  <span>{progress}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-900 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!file || progress !== null}
            onClick={handleUpload}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-1.5"
          >
            {progress !== null && <Loader2 className="w-3 h-3 animate-spin" />}
            <span>Upload & Save</span>
          </button>
        </div>
      </div>
    </div>
  );
}
