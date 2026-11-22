"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrgScope } from "@/lib/auth/guards";

export async function createCampaign(params: {
  name: string;
  playlistId: string;
  priority?: number;
  startsAt: string;
  endsAt?: string;
  timezone?: string;
  dailyStart?: string;
  dailyEnd?: string;
  daysOfWeek?: number[];
  deviceId?: string;
  groupId?: string;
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

  // 1. Insert Campaign
  const { data: campaign, error: campError } = await supabase
    .from("campaigns")
    .insert({
      org_id: member.org_id,
      name: params.name.trim(),
      playlist_id: params.playlistId,
      status: "active",
      priority: params.priority || 0,
      starts_at: params.startsAt,
      ends_at: params.endsAt || null,
      timezone: params.timezone || "UTC",
      daily_start: params.dailyStart || null,
      daily_end: params.dailyEnd || null,
      days_of_week: params.daysOfWeek || null,
      created_by: user.id,
    })
    .select()
    .single();

  if (campError) return { error: campError.message };

  // 2. Insert Assignment if provided
  if (params.deviceId || params.groupId) {
    const { error: assignError } = await supabase.from("campaign_assignments").insert({
      org_id: member.org_id,
      campaign_id: campaign.id,
      device_id: params.deviceId || null,
      group_id: params.groupId || null,
    });

    if (assignError) return { error: assignError.message };
  }

  revalidatePath("/campaigns");
  return { data: campaign };
}

export async function deleteCampaign(campaignId: string) {
  const supabase = await createClient();

  const { error } = await supabase.from("campaigns").delete().eq("id", campaignId);
  if (error) return { error: error.message };

  revalidatePath("/campaigns");
  return { success: true };
}

export async function toggleCampaignStatus(campaignId: string, currentStatus: string) {
  const supabase = await createClient();
  const nextStatus = currentStatus === "active" ? "paused" : "active";

  const { error } = await supabase
    .from("campaigns")
    .update({ status: nextStatus })
    .eq("id", campaignId);

  if (error) return { error: error.message };

  revalidatePath("/campaigns");
  return { success: true, status: nextStatus };
}

/**
 * Executes the database stored procedure to preview the real manifest that would be sent to a physical screen.
 */
export async function getResolvedManifestPreview(deviceId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  // resolve_device_manifest is intentionally service-role only. Resolve the
  // device's org with the admin client, then verify the caller is scoped to
  // that org before invoking the canonical resolver server-side.
  const admin = createAdminClient();
  const { data: device, error: deviceError } = await admin
    .from("devices")
    .select("id, org_id")
    .eq("id", deviceId)
    .maybeSingle();

  if (deviceError) return { error: deviceError.message };
  if (!device) return { error: "Device not found." };

  const scope = await requireOrgScope(device.org_id);
  if (!scope.ok) return { error: scope.error };

  const { data, error } = await admin.rpc("resolve_device_manifest", {
    p_device_id: deviceId,
  });

  if (error) {
    return { error: error.message };
  }

  return { data };
}
