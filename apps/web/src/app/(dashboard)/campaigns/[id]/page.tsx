import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CampaignDetailClient } from "./CampaignDetailClient";

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [campaignRes, devicesRes] = await Promise.all([
    supabase
      .from("campaigns")
      .select("id, name, status, priority, starts_at, ends_at, timezone, playlists(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("devices").select("id, name, status").order("name"),
  ]);

  if (!campaignRes.data) {
    notFound();
  }

  return (
    <CampaignDetailClient
      campaign={campaignRes.data}
      devices={devicesRes.data || []}
    />
  );
}
