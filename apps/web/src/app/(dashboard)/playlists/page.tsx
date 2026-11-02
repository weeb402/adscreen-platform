import { createClient } from "@/lib/supabase/server";
import { PlaylistListClient } from "./PlaylistListClient";

export default async function PlaylistsPage() {
  const supabase = await createClient();

  const { data: playlists } = await supabase
    .from("playlists")
    .select("id, name, description, created_at, playlist_items(id, duration_seconds)")
    .order("created_at", { ascending: false });

  return <PlaylistListClient initialPlaylists={playlists || []} />;
}
