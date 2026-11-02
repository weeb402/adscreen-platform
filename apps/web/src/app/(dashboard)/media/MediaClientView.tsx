"use client";

import { useState } from "react";
import { deleteMediaAsset } from "@/app/media/actions";
import { MediaUploadModal } from "@/components/media/MediaUploadModal";
import { AddWebsiteModal } from "@/components/media/AddWebsiteModal";
import { AddInstagramModal } from "@/components/media/AddInstagramModal";
import {
  UploadCloud,
  Globe,
  Instagram,
  FileVideo,
  FileImage,
  Trash2,
  ExternalLink,
  Search,
  LayoutGrid,
  List,
  Clock,
  HardDrive,
  AlertTriangle,
} from "lucide-react";

interface MediaAsset {
  id: string;
  type: string;
  title: string;
  storage_path: string | null;
  mime_type: string;
  size_bytes: number;
  duration_ms: number | null;
  url: string | null;
  instagram_url: string | null;
  created_at: string;
  category_id: string | null;
  media_categories?: { name: string } | null;
}

interface MediaClientViewProps {
  initialAssets: MediaAsset[];
  categories: { id: string; name: string }[];
}

export function MediaClientView({ initialAssets, categories }: MediaClientViewProps) {
  const [assets, setAssets] = useState<MediaAsset[]>(initialAssets);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isWebsiteOpen, setIsWebsiteOpen] = useState(false);
  const [isInstagramOpen, setIsInstagramOpen] = useState(false);

  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = assets.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = selectedCategory === "all" || item.category_id === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  async function handleDelete(id: string) {
    if (!confirm("Are you sure you want to delete this media asset?")) return;

    setDeleteError(null);
    setDeletingId(id);

    const res = await deleteMediaAsset(id);
    if (res.error) {
      setDeleteError(res.error);
    } else {
      setAssets((prev) => prev.filter((a) => a.id !== id));
    }
    setDeletingId(null);
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Modals Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Media Library</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Manage videos, static images, responsive web pages, and social media items.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsUploadOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload File</span>
          </button>
          <button
            onClick={() => setIsWebsiteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            <Globe className="w-3.5 h-3.5 text-indigo-600" />
            <span>Add Web URL</span>
          </button>
          <button
            onClick={() => setIsInstagramOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            <Instagram className="w-3.5 h-3.5 text-pink-600" />
            <span>Instagram [B]</span>
          </button>
        </div>
      </div>

      {deleteError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <span>{deleteError}</span>
        </div>
      )}

      {/* Filter and View Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {categories.length > 0 && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
          <button
            onClick={() => setViewMode("grid")}
            className={`p-1.5 rounded-md transition-colors ${
              viewMode === "grid" ? "bg-slate-100 text-slate-900" : "text-slate-400 hover:text-slate-600"
            }`}
            title="Grid View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode("table")}
            className={`p-1.5 rounded-md transition-colors ${
              viewMode === "table" ? "bg-slate-100 text-slate-900" : "text-slate-400 hover:text-slate-600"
            }`}
            title="Table View"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Media Content View */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <UploadCloud className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-900">No Media Assets Found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto mb-5">
            Get started by uploading your brand video, promo image, or embedding a dynamic website.
          </p>
          <button
            onClick={() => setIsUploadOpen(true)}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
          >
            Upload Your First File
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col group"
            >
              {/* Media Preview Box */}
              <div className="h-40 bg-slate-900 flex items-center justify-center relative overflow-hidden">
                {item.type === "video" ? (
                  <FileVideo className="w-12 h-12 text-indigo-400" />
                ) : item.type === "image" ? (
                  <FileImage className="w-12 h-12 text-emerald-400" />
                ) : item.type === "website" ? (
                  <Globe className="w-12 h-12 text-blue-400" />
                ) : (
                  <Instagram className="w-12 h-12 text-pink-400" />
                )}

                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-950/80 text-white border border-slate-700/50">
                  {item.type}
                </span>

                {item.duration_ms && (
                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-medium bg-slate-950/80 text-slate-300 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{Math.round(item.duration_ms / 1000)}s</span>
                  </span>
                )}
              </div>

              {/* Media Card Info */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 truncate mb-1" title={item.title}>
                    {item.title}
                  </h4>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    {item.size_bytes > 0 && (
                      <span className="flex items-center gap-1">
                        <HardDrive className="w-3 h-3" />
                        <span>{(item.size_bytes / (1024 * 1024)).toFixed(1)} MB</span>
                      </span>
                    )}
                    {item.media_categories && (
                      <span className="text-slate-600 font-medium">• {item.media_categories.name}</span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  {item.url || item.instagram_url ? (
                    <a
                      href={item.url || item.instagram_url || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-slate-600 hover:text-slate-900 font-medium flex items-center gap-1"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-[10px] text-slate-400 font-mono">Verified SHA-256</span>
                  )}

                  <button
                    disabled={deletingId === item.id}
                    onClick={() => handleDelete(item.id)}
                    className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors disabled:opacity-50"
                    title="Delete media"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Size</th>
                <th className="py-3 px-4">Added</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900">{item.title}</td>
                  <td className="py-3 px-4 capitalize">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                      {item.type}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {item.duration_ms ? `${Math.round(item.duration_ms / 1000)}s` : "-"}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {item.size_bytes > 0 ? `${(item.size_bytes / (1024 * 1024)).toFixed(1)} MB` : "-"}
                  </td>
                  <td className="py-3 px-4 text-slate-400">
                    {new Date(item.created_at).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors disabled:opacity-50"
                      title="Delete media"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      <MediaUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        categories={categories}
      />
      <AddWebsiteModal
        isOpen={isWebsiteOpen}
        onClose={() => setIsWebsiteOpen(false)}
        categories={categories}
      />
      <AddInstagramModal
        isOpen={isInstagramOpen}
        onClose={() => setIsInstagramOpen(false)}
        categories={categories}
      />
    </div>
  );
}
