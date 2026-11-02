"use client";

import { useState } from "react";
import Link from "next/link";
import { addPlaylistItem, removePlaylistItem, reorderPlaylistItems } from "@/app/playlists/actions";
import {
  ArrowLeft,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  Clock,
  Layers,
  FileVideo,
  FileImage,
  Globe,
  Instagram,
  Check,
  AlertCircle,
  Loader2,
} from "lucide-react";

interface MediaAsset {
  id: string;
  title: string;
  type: string;
  mime_type: string;
  duration_ms: number | null;
}

interface PlaylistItem {
  id: string;
  position: number;
  duration_seconds: number | null;
  fit: "contain" | "cover";
  media_id: string;
  media_assets: MediaAsset;
}

interface Playlist {
  id: string;
  name: string;
  description: string | null;
  playlist_items: PlaylistItem[];
}

interface PlaylistEditorProps {
  playlist: Playlist;
  availableMedia: MediaAsset[];
}

export function PlaylistEditorClient({ playlist, availableMedia }: PlaylistEditorProps) {
  const [items, setItems] = useState<PlaylistItem[]>(
    [...playlist.playlist_items].sort((a, b) => a.position - b.position)
  );
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedMediaId, setSelectedMediaId] = useState("");
  const [duration, setDuration] = useState(10);
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMediaId) return;

    setError(null);
    setLoading(true);

    const res = await addPlaylistItem({
      playlistId: playlist.id,
      mediaId: selectedMediaId,
      durationSeconds: duration,
      fit,
    });

    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      const addedMedia = availableMedia.find((m) => m.id === selectedMediaId);
      const newItem: PlaylistItem = {
        ...res.data,
        media_assets: addedMedia || {
          id: selectedMediaId,
          title: "Added Asset",
          type: "image",
          mime_type: "image/jpeg",
          duration_ms: null,
        },
      };
      setItems((prev) => [...prev, newItem]);
      setIsAddOpen(false);
      setSelectedMediaId("");
    }
    setLoading(false);
  }

  async function handleRemove(itemId: string) {
    const res = await removePlaylistItem(itemId, playlist.id);
    if (!res.error) {
      setItems((prev) => prev.filter((i) => i.id !== itemId));
    }
  }

  async function moveItem(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const newItems = [...items];
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;

    setItems(newItems);
    await reorderPlaylistItems(
      playlist.id,
      newItems.map((i) => i.id)
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
          <Link
            href="/playlists"
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{playlist.name}</h1>
            <p className="text-xs text-slate-500 font-medium">
              {playlist.description || "Sequence loop builder"}
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Media Item</span>
        </button>
      </div>

      {/* Item Sequence List */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Layers className="w-4 h-4 text-slate-500" />
            <span>Playlist Loop Sequence ({items.length} items)</span>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-12 text-center">
            <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-xs font-bold text-slate-800">This Playlist is Empty</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto mb-4">
              Add images, videos, or websites from your media library to assemble the loop.
            </p>
            <button
              onClick={() => setIsAddOpen(true)}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
            >
              Add First Item
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item, index) => {
              const media = item.media_assets;
              const isVideo = media?.type === "video";

              return (
                <div
                  key={item.id}
                  className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <span className="w-6 h-6 rounded bg-slate-100 text-slate-600 flex items-center justify-center font-mono font-bold text-xs">
                      {index + 1}
                    </span>

                    <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                      {media?.type === "video" ? (
                        <FileVideo className="w-5 h-5 text-indigo-600" />
                      ) : media?.type === "image" ? (
                        <FileImage className="w-5 h-5 text-emerald-600" />
                      ) : media?.type === "website" ? (
                        <Globe className="w-5 h-5 text-blue-600" />
                      ) : (
                        <Instagram className="w-5 h-5 text-pink-600" />
                      )}
                    </div>

                    <div>
                      <div className="text-xs font-bold text-slate-900">{media?.title || "Asset"}</div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                        <span className="capitalize font-semibold text-slate-600">{media?.type}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {isVideo ? "Plays to completion" : `${item.duration_seconds || 10} seconds`}
                        </span>
                        <span>•</span>
                        <span className="capitalize">Fit: {item.fit}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={index === 0}
                      onClick={() => moveItem(index, "up")}
                      className="p-1.5 text-slate-400 hover:text-slate-800 rounded disabled:opacity-30"
                      title="Move Up"
                    >
                      <MoveUp className="w-4 h-4" />
                    </button>
                    <button
                      disabled={index === items.length - 1}
                      onClick={() => moveItem(index, "down")}
                      className="p-1.5 text-slate-400 hover:text-slate-800 rounded disabled:opacity-30"
                      title="Move Down"
                    >
                      <MoveDown className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleRemove(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                      title="Remove from playlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Media Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <h3 className="text-sm font-bold text-slate-900">Add Item to Playlist</h3>
              <button onClick={() => setIsAddOpen(false)} className="text-slate-400 hover:text-slate-600 text-xs font-semibold">
                ✕
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {availableMedia.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-xs text-slate-500 mb-4">No media assets in library yet.</p>
                <Link
                  href="/media"
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg"
                >
                  Go to Media Library
                </Link>
              </div>
            ) : (
              <form onSubmit={handleAddItem} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Select Media Asset</label>
                  <select
                    required
                    value={selectedMediaId}
                    onChange={(e) => setSelectedMediaId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">Choose an asset...</option>
                    {availableMedia.map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.type.toUpperCase()}] {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Duration (seconds)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={600}
                    value={duration}
                    onChange={(e) => setDuration(parseInt(e.target.value) || 10)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Applies to images and web slides. Video assets play until video end.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fit Mode</label>
                  <select
                    value={fit}
                    onChange={(e) => setFit(e.target.value as "contain" | "cover")}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="contain">Contain (Preserve aspect ratio with black bars)</option>
                    <option value="cover">Cover (Fill entire display, cropping edges if needed)</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAddOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !selectedMediaId}
                    className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {loading && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Add to Playlist</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
