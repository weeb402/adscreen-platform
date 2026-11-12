"use client";

import { useState } from "react";
import Link from "next/link";
import { createPlaylist, deletePlaylist } from "@/app/playlists/actions";
import { ListVideo, Plus, Trash2, ArrowRight, Clock, Layers, Loader2, AlertCircle } from "lucide-react";

interface Playlist {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  playlist_items: { id: string; duration_seconds: number | null }[];
}

export function PlaylistListClient({ initialPlaylists }: { initialPlaylists: Playlist[] }) {
  const [playlists, setPlaylists] = useState<Playlist[]>(initialPlaylists);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await createPlaylist(name, description);
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setPlaylists((prev) => [{ ...res.data, playlist_items: [] }, ...prev]);
      setIsModalOpen(false);
      setName("");
      setDescription("");
    }
    setLoading(false);
  }

  async function handleDelete(id: string) {
    if (!confirm("Are you sure you want to delete this playlist?")) return;
    const res = await deletePlaylist(id);
    if (res.error) {
      alert(res.error);
    } else {
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-neutral-200 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-900">
            Playlists &amp; Timing
          </h1>
          <p className="text-xs text-neutral-500 font-medium mt-1">
            Sequence your video and image slides and configure per-slide display durations (5s - 60s).
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-full shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Playlist</span>
        </button>
      </div>

      {playlists.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-12 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#D60002] flex items-center justify-center mx-auto mb-3 border border-red-100">
            <ListVideo className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-neutral-900">No Playlists Created Yet</h3>
          <p className="text-xs text-neutral-500 mt-1 max-w-sm mx-auto mb-5">
            Playlists organize multiple ad creatives so they broadcast seamlessly in a continuous playback loop.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-5 py-2.5 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-full shadow-sm transition-all"
          >
            Create Your First Playlist
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {playlists.map((playlist) => {
            const itemCount = playlist.playlist_items?.length || 0;
            const totalDurationSec =
              playlist.playlist_items?.reduce((acc, curr) => acc + (curr.duration_seconds || 10), 0) || 0;

            return (
              <div
                key={playlist.id}
                className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="p-2 rounded-xl bg-neutral-100 text-neutral-900 border border-neutral-200">
                      <ListVideo className="w-4 h-4 text-neutral-800" />
                    </div>
                    <button
                      onClick={() => handleDelete(playlist.id)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition"
                      title="Delete playlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h3 className="text-sm font-bold text-neutral-900 group-hover:text-[#D60002] transition">
                    {playlist.name}
                  </h3>
                  <p className="text-xs text-neutral-500 mt-1 line-clamp-2">
                    {playlist.description || "Continuous ad loop playlist"}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-neutral-100">
                  <div className="flex items-center justify-between text-xs text-neutral-600 mb-3">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Layers className="w-3.5 h-3.5 text-neutral-700" />
                      <span>{itemCount} {itemCount === 1 ? "ad slide" : "ad slides"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-medium">
                      <Clock className="w-3.5 h-3.5 text-[#D60002]" />
                      <span>{totalDurationSec}s loop total</span>
                    </div>
                  </div>

                  <Link
                    href={`/playlists/${playlist.id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-neutral-100 hover:bg-black hover:text-white border border-neutral-200 text-neutral-900 text-xs font-bold transition-all"
                  >
                    <span>Edit Slides &amp; Timing</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 mb-5">
              <h3 className="text-base font-bold text-neutral-900">Create New Playlist</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 text-sm font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-900 mb-1">Playlist Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ground Floor Standee Morning Loop"
                  className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-xl text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600 shadow-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-900 mb-1">Description (Optional)</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Daily promotions & branding videos"
                  className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-xl text-neutral-900 focus:outline-none focus:ring-2 focus:ring-red-600 shadow-sm"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-full transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !name.trim()}
                  className="px-5 py-2 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-full shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create &amp; Add Media</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
