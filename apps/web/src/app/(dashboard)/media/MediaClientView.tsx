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
  Smartphone,
  Tv,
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

  function formatBytes(bytes: number) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ivory-300 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-[10px] font-bold uppercase tracking-wider">
              Asset Vault
            </span>
            <span className="text-xs text-stone-400">•</span>
            <span className="text-xs text-stone-500 font-medium">High-Resolution 4K &amp; Full HD</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-teal-950">Ad Creatives &amp; Media</h1>
          <p className="text-xs text-stone-600 font-medium mt-0.5">
            Portrait (9:16 vertical standee) aur Landscape (16:9 TV) ke liye high-resolution MP4 videos aur images manage karein.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold rounded-xl shadow-md shadow-coral-500/20 transition-all hover:scale-[1.02]"
          >
            <UploadCloud className="w-4 h-4" />
            <span>+ Upload High-Res File</span>
          </button>
          <button
            onClick={() => setIsWebsiteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-ivory-50 text-stone-700 border border-ivory-300 text-xs font-semibold rounded-xl shadow-sm transition"
          >
            <Globe className="w-3.5 h-3.5 text-teal-700" />
            <span>Web URL</span>
          </button>
          <button
            onClick={() => setIsInstagramOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-ivory-50 text-stone-700 border border-ivory-300 text-xs font-semibold rounded-xl shadow-sm transition"
          >
            <Instagram className="w-3.5 h-3.5 text-pink-600" />
            <span>Instagram Embed</span>
          </button>
        </div>
      </div>

      {deleteError && (
        <div className="p-3.5 rounded-xl bg-coral-50 border border-coral-200 text-xs text-coral-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-coral-600 shrink-0" />
          <span>{deleteError}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-ivory-300 shadow-sm">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search creatives by title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-ivory-50 border border-ivory-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-900"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 text-xs bg-ivory-50 border border-ivory-300 rounded-lg text-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-900"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 self-end sm:self-auto">
          <button
            onClick={() => setViewMode("grid")}
            className={`p-1.5 rounded-lg border text-xs ${
              viewMode === "grid"
                ? "bg-teal-950 text-white border-teal-950"
                : "bg-white text-stone-600 border-ivory-300 hover:bg-ivory-50"
            }`}
            title="Grid view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode("table")}
            className={`p-1.5 rounded-lg border text-xs ${
              viewMode === "table"
                ? "bg-teal-950 text-white border-teal-950"
                : "bg-white text-stone-600 border-ivory-300 hover:bg-ivory-50"
            }`}
            title="Table view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Assets Grid / Table */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center bg-white border border-ivory-300 rounded-2xl shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-coral-50 text-coral-500 flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-teal-950">No Ad Creatives Found</h3>
          <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
            Abhi koi media upload nahi hua hai. Upar &quot;Upload High-Res File&quot; button se video ya image add karein.
          </p>
          <button
            onClick={() => setIsUploadOpen(true)}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload Your First Creative</span>
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-ivory-300 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between group"
            >
              <div className="h-44 bg-ivory-100 flex items-center justify-center relative border-b border-ivory-200">
                {item.type === "video" ? (
                  <div className="flex flex-col items-center gap-2 text-stone-400">
                    <FileVideo className="w-10 h-10 text-teal-800" />
                    <span className="text-[10px] font-bold text-teal-900 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                      MP4 Video
                    </span>
                  </div>
                ) : item.type === "image" ? (
                  <div className="flex flex-col items-center gap-2 text-stone-400">
                    <FileImage className="w-10 h-10 text-coral-500" />
                    <span className="text-[10px] font-bold text-coral-700 bg-coral-50 px-2 py-0.5 rounded-full border border-coral-200">
                      4K / HD Poster
                    </span>
                  </div>
                ) : item.type === "website" ? (
                  <div className="flex flex-col items-center gap-2 text-stone-400">
                    <Globe className="w-10 h-10 text-teal-700" />
                    <span className="text-[10px] font-bold text-stone-600 bg-white px-2 py-0.5 rounded-full border border-ivory-300">
                      Web URL
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-stone-400">
                    <Instagram className="w-10 h-10 text-pink-500" />
                    <span className="text-[10px] font-bold text-pink-700 bg-pink-50 px-2 py-0.5 rounded-full border border-pink-200">
                      Instagram Embed
                    </span>
                  </div>
                )}

                <div className="absolute top-2.5 right-2.5">
                  <button
                    onClick={() => handleDelete(item.id)}
                    disabled={deletingId === item.id}
                    className="p-1.5 rounded-lg bg-white/90 hover:bg-coral-50 text-stone-400 hover:text-coral-600 shadow-sm transition border border-ivory-300"
                    title="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-xs font-bold text-teal-950 truncate mb-1" title={item.title}>
                    {item.title}
                  </h3>
                  <div className="text-[11px] text-stone-500 flex items-center gap-2">
                    <span>{formatBytes(item.size_bytes)}</span>
                    {item.duration_ms && (
                      <>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-stone-400" />
                          {Math.round(item.duration_ms / 1000)}s
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-ivory-200 flex items-center justify-between text-[11px] text-stone-400">
                  <span>{new Date(item.created_at).toLocaleDateString()}</span>
                  <span className="font-medium text-teal-900 bg-teal-50 px-2 py-0.5 rounded">
                    Ready for Playlist
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-ivory-300 rounded-2xl overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs text-stone-700">
            <thead className="bg-ivory-100 text-teal-950 border-b border-ivory-300 text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3.5">Title</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5">Size</th>
                <th className="p-3.5">Duration</th>
                <th className="p-3.5">Created</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-ivory-50/60 transition">
                  <td className="p-3.5 font-bold text-teal-950">{item.title}</td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-900 font-semibold text-[10px]">
                      {item.type}
                    </span>
                  </td>
                  <td className="p-3.5">{formatBytes(item.size_bytes)}</td>
                  <td className="p-3.5">{item.duration_ms ? `${Math.round(item.duration_ms / 1000)}s` : "—"}</td>
                  <td className="p-3.5 text-stone-400">{new Date(item.created_at).toLocaleDateString()}</td>
                  <td className="p-3.5 text-right">
                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="p-1 rounded-md text-stone-400 hover:text-coral-600 hover:bg-coral-50 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
        onClose={() => {
          setIsUploadOpen(false);
          window.location.reload();
        }}
        categories={categories}
      />

      <AddWebsiteModal
        isOpen={isWebsiteOpen}
        onClose={() => {
          setIsWebsiteOpen(false);
          window.location.reload();
        }}
        categories={categories}
      />

      <AddInstagramModal
        isOpen={isInstagramOpen}
        onClose={() => {
          setIsInstagramOpen(false);
          window.location.reload();
        }}
        categories={categories}
      />
    </div>
  );
}
