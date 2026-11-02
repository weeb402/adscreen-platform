import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NewCampaignFormClient } from "./NewCampaignFormClient";

export default async function NewCampaignPage() {
  const supabase = await createClient();

  const [playlistsRes, devicesRes, groupsRes] = await Promise.all([
    supabase.from("playlists").select("id, name").order("name"),
    supabase.from("devices").select("id, name, status").order("name"),
    supabase.from("device_groups").select("id, name").order("name"),
  ]);

  return (
    <NewCampaignFormClient
      playlists={playlistsRes.data || []}
      devices={devicesRes.data || []}
      groups={groupsRes.data || []}
    />
  );
}
