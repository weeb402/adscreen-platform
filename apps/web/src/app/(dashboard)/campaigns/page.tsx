import { createClient } from "@/lib/supabase/server";
import { CampaignListClient } from "./CampaignListClient";

export default async function CampaignsPage() {
  const supabase = await createClient();

  const { data: campaigns } = await supabase
    .from("campaigns")
    .select(
      "id, name, status, priority, starts_at, ends_at, timezone, playlists(name), campaign_assignments(id, devices(name), device_groups(name))"
    )
    .order("priority", { ascending: false });

  return <CampaignListClient initialCampaigns={campaigns || []} />;
}
