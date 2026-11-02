import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PlaylistEditorClient } from "./PlaylistEditorClient";

export default async function PlaylistDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [playlistRes, mediaRes] = await Promise.all([
    supabase
      .from("playlists")
      .select("*, playlist_items(*, media_assets(*))")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("media_assets")
      .select("id, title, type, mime_type, duration_ms")
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  if (!playlistRes.data) {
    notFound();
  }

  return (
    <PlaylistEditorClient
      playlist={playlistRes.data}
      availableMedia={mediaRes.data || []}
    />
  );
}
