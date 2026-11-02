"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createPlaylist(name: string, description?: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!member || !["editor", "admin", "owner"].includes(member.role)) {
    return { error: "Permission denied: Requires editor role." };
  }

  const { data, error } = await supabase
    .from("playlists")
    .insert({
      org_id: member.org_id,
      name: name.trim(),
      description: description?.trim() || null,
    })
    .select()
    .single();

  if (error) return { error: error.message };

  revalidatePath("/playlists");
  return { data };
}

export async function deletePlaylist(playlistId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  // Check if used in active campaigns
  const { data: campaigns } = await supabase
    .from("campaigns")
    .select("id, name")
    .eq("playlist_id", playlistId);

  if (campaigns && campaigns.length > 0) {
    const names = campaigns.map((c) => c.name).join(", ");
    return { error: `Cannot delete: Playlist is referenced by active campaign(s): ${names}` };
  }

  const { error } = await supabase.from("playlists").delete().eq("id", playlistId);
  if (error) return { error: error.message };

  revalidatePath("/playlists");
  return { success: true };
}

export async function addPlaylistItem(params: {
  playlistId: string;
  mediaId: string;
  durationSeconds?: number;
  fit?: "contain" | "cover";
  transition?: string;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!member || !["editor", "admin", "owner"].includes(member.role)) {
    return { error: "Permission denied: Requires editor role." };
  }

  // Get current max position
  const { data: items } = await supabase
    .from("playlist_items")
    .select("position")
    .eq("playlist_id", params.playlistId)
    .order("position", { ascending: false })
    .limit(1);

  const nextPos = (items?.[0]?.position || 0) + 1;

  const { data, error } = await supabase
    .from("playlist_items")
    .insert({
      playlist_id: params.playlistId,
      org_id: member.org_id,
      media_id: params.mediaId,
      position: nextPos,
      duration_seconds: params.durationSeconds || null,
      fit: params.fit || "contain",
      transition: params.transition || "none",
    })
    .select()
    .single();

  if (error) return { error: error.message };

  revalidatePath(`/playlists/${params.playlistId}`);
  return { data };
}

export async function removePlaylistItem(itemId: string, playlistId: string) {
  const supabase = await createClient();

  const { error } = await supabase.from("playlist_items").delete().eq("id", itemId);
  if (error) return { error: error.message };

  revalidatePath(`/playlists/${playlistId}`);
  return { success: true };
}

export async function reorderPlaylistItems(playlistId: string, orderedItemIds: string[]) {
  const supabase = await createClient();

  // Update positions sequentially
  for (let i = 0; i < orderedItemIds.length; i++) {
    // Add 1000 temporarily to avoid deferrable unique constraint collisions
    await supabase
      .from("playlist_items")
      .update({ position: i + 1000 })
      .eq("id", orderedItemIds[i]);
  }

  for (let i = 0; i < orderedItemIds.length; i++) {
    await supabase
      .from("playlist_items")
      .update({ position: i + 1 })
      .eq("id", orderedItemIds[i]);
  }

  revalidatePath(`/playlists/${playlistId}`);
  return { success: true };
}
