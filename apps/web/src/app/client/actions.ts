"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePairingCodeForClient, logAuditEvent } from "@/lib/db/saas-store";
import { getOrganizationQuota } from "@/lib/db/quotas";
import { broadcastDeviceCommands } from "@/lib/device/broadcast";
import { getStorageProvider } from "@/lib/storage/provider";
import {
  applyDifferentContentToScreens,
  applySameContentToScreens,
  getScreenPlaylistSummaries,
} from "@/lib/media/client-ads";

/**
 * Client Action: Generate single-use 6-character pairing code
 */
export async function generatePairingCodeAction(deviceName?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const res = await generatePairingCodeForClient(member.org_id, deviceName);
  if (res.error) return { error: res.error };

  // The pending screen row is created before the physical standee claims the
  // code, so make it visible in the portal immediately.
  revalidatePath("/client");

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: "pairing_code_generated",
    entityType: "device",
    // Never persist the raw pairing code; only non-secret audit context.
    metadata: {
      deviceId: res.deviceId,
      deviceName: deviceName?.trim() || null,
      expiresAt: res.expiresAt,
    },
  });

  return res;
}

/**
 * Client Action: Delete own media asset
 */
export async function deleteClientMediaAction(mediaId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const admin = createAdminClient();

  // Verify ownership (IDOR check)
  const { data: asset, error: assetError } = await admin
    .from("media_assets")
    .select("id, org_id, storage_path")
    .eq("id", mediaId)
    .eq("org_id", member.org_id)
    .maybeSingle();

  if (assetError) {
    return { error: `Could not verify media ownership: ${assetError.message}` };
  }

  if (!asset) {
    return { error: "Media item not found or permission denied." };
  }

  // Delete from storage first so cloud quota is reclaimed immediately.
  if (asset.storage_path) {
    try {
      await getStorageProvider().deleteFile(asset.storage_path);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown storage deletion error.";
      return {
        error: `Could not delete the media file from storage: ${message}. Please try again so your quota can be reclaimed.`,
      };
    }
  }

  // playlist_items.media_id is ON DELETE RESTRICT: unlink the asset first.
  const { error: unlinkError } = await admin
    .from("playlist_items")
    .delete()
    .eq("org_id", member.org_id)
    .eq("media_id", mediaId);
  if (unlinkError) {
    return { error: `Could not remove media from playlists: ${unlinkError.message}` };
  }

  // Delete from DB
  const { error: deleteError } = await admin
    .from("media_assets")
    .delete()
    .eq("id", mediaId)
    .eq("org_id", member.org_id);
  if (deleteError) {
    return { error: `Could not delete media record: ${deleteError.message}` };
  }

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: "media_deleted",
    entityType: "media",
    entityId: mediaId,
  });

  revalidatePath("/client");
  return { success: true };
}

/**
 * Client Action: Update ad loop duration (5–60 sec)
 */
export async function updateMediaDurationAction(mediaId: string, durationSec: number) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const cleanDuration = Math.min(60, Math.max(5, durationSec));
  const admin = createAdminClient();

  const { error: durationError } = await admin
    .from("media_assets")
    .update({ duration_ms: cleanDuration * 1000 })
    .eq("id", mediaId)
    .eq("org_id", member.org_id);

  if (durationError) {
    return { error: `Could not update the ad duration: ${durationError.message}` };
  }

  return { success: true, durationSec: cleanDuration };
}

type SameStartPayload = {
  mode: "same";
  mediaIds: string[];
};

type DifferentAssignments = Record<string, string[]>;

type StartPayload = SameStartPayload | { mode?: "start_legacy" };

/**
 * Client Action: Control Playback (Start / Pause / Resume / Stop)
 */
export async function controlClientPlaybackAction(
  deviceIds: string[],
  commandType: "start" | "pause" | "resume" | "stop",
  startPayload?: StartPayload
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const account = await getOrganizationQuota(member.org_id);
  if (account?.planStatus === "suspended") {
    return { error: "Account suspended. Playback controls are disabled." };
  }

  const uniqueDeviceIds = Array.from(new Set((deviceIds || []).filter(Boolean)));
  if (uniqueDeviceIds.length === 0) {
    return { error: "Select at least one screen." };
  }

  const admin = createAdminClient();

  const { data: validDevices, error: validDevicesError } = await admin
    .from("devices")
    .select("id, name")
    .eq("org_id", member.org_id)
    .in("id", uniqueDeviceIds);

  if (validDevicesError) {
    return { error: `Screen lookup failed: ${validDevicesError.message}` };
  }
  if (!validDevices || validDevices.length === 0) {
    return { error: "No valid screens found for your account." };
  }

  const targetIds = validDevices.map((d) => d.id);
  const nowIso = new Date().toISOString();

  if (commandType === "start") {
    if (startPayload && "mode" in startPayload && startPayload.mode === "same") {
      const res = await applySameContentToScreens(
        member.org_id,
        targetIds,
        startPayload.mediaIds || []
      );
      if (!res.ok) return { error: res.error || "Failed to assign content." };
    } else {
      return {
        error:
          "Choose which ads to play. Use Same Content with selected media, or save Different Content per screen.",
      };
    }
  }

  let commandTypeValue: "play" | "resume" | "pause" | "stop";
  let broadcastType: string;
  let deviceUpdate: Record<string, unknown>;

  if (commandType === "start") {
    commandTypeValue = "play";
    broadcastType = "play";
    deviceUpdate = { kiosk_active: true, kiosk_desired: true, paused: false };
  } else if (commandType === "resume") {
    commandTypeValue = "resume";
    broadcastType = "resume";
    deviceUpdate = { paused: false };
  } else if (commandType === "pause") {
    commandTypeValue = "pause";
    broadcastType = "pause";
    deviceUpdate = { paused: true };
  } else {
    commandTypeValue = "stop";
    broadcastType = "stop";
    deviceUpdate = { kiosk_active: false, kiosk_desired: false, paused: true };
  }

  const commands: Array<Record<string, unknown>> = targetIds.map((id) => ({
    org_id: member.org_id,
    device_id: id,
    type: commandTypeValue,
    payload: { triggeredBy: `client_${commandType}`, startedAt: nowIso },
    status: "pending",
    created_by: user.id,
  }));

  if (commandType === "start") {
    for (const id of targetIds) {
      commands.push({
        org_id: member.org_id,
        device_id: id,
        type: "sync_now",
        payload: { triggeredBy: "start_playback" },
        status: "pending",
        created_by: user.id,
      });
    }
  }

  const [deviceResult, commandResult] = await Promise.all([
    admin
      .from("devices")
      .update(deviceUpdate)
      .eq("org_id", member.org_id)
      .in("id", targetIds),
    admin.from("device_commands").insert(commands),
  ]);

  if (deviceResult.error) return { error: deviceResult.error.message };
  if (commandResult.error) return { error: commandResult.error.message };

  await broadcastDeviceCommands(targetIds, broadcastType);

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: `playback_${commandType}`,
    entityType: "device",
    metadata: { screenCount: targetIds.length, deviceIds: targetIds },
  });

  revalidatePath("/client");
  return { success: true, count: targetIds.length };
}

/**
 * Client Action: update a screen's remote orientation/mute settings.
 * A sync_now command is queued so the player applies it on its next command poll.
 */
export async function updateClientDeviceDisplayAction(
  deviceId: string,
  patch: {
    orientation?: "portrait" | "reverse_portrait" | "landscape";
    is_muted?: boolean;
    muted?: boolean;
  }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const account = await getOrganizationQuota(member.org_id);
  if (account?.planStatus === "suspended") {
    return { error: "Account suspended. Display controls are disabled." };
  }

  const update: Record<string, unknown> = {};
  if (
    patch.orientation === "portrait" ||
    patch.orientation === "reverse_portrait" ||
    patch.orientation === "landscape"
  ) {
    update.orientation = patch.orientation;
  }
  const requestedMuted =
    typeof patch.muted === "boolean"
      ? patch.muted
      : typeof patch.is_muted === "boolean"
        ? patch.is_muted
        : null;
  if (requestedMuted !== null) {
    // `muted` is canonical; `is_muted` stays in lockstep for legacy players.
    update.muted = requestedMuted;
    update.is_muted = requestedMuted;
  }
  if (Object.keys(update).length === 0) {
    return { error: "No display setting was provided." };
  }

  const admin = createAdminClient();
  const { data: device, error: deviceError } = await admin
    .from("devices")
    .select("id, name")
    .eq("id", deviceId)
    .eq("org_id", member.org_id)
    .maybeSingle();

  if (deviceError) {
    return { error: `Screen lookup failed: ${deviceError.message}` };
  }
  if (!device) return { error: "No valid screen found for your account." };

  const nowIso = new Date().toISOString();
  let deviceResult = await admin
    .from("devices")
    .update(update)
    .eq("id", deviceId)
    .eq("org_id", member.org_id);
  if (deviceResult.error && typeof update.muted === "boolean") {
    // Older environments may not have the canonical column yet.
    const legacyUpdate = { ...update };
    delete legacyUpdate.muted;
    deviceResult = await admin
      .from("devices")
      .update(legacyUpdate)
      .eq("id", deviceId)
      .eq("org_id", member.org_id);
  }
  const [resolvedDeviceResult, commandResult] = await Promise.all([
    Promise.resolve(deviceResult),
    admin.from("device_commands").insert({
      org_id: member.org_id,
      device_id: deviceId,
      type: "sync_now",
      payload: {
        triggeredBy: "client_display_settings",
        startedAt: nowIso,
        ...update,
      },
      status: "pending",
      created_by: user.id,
    }),
  ]);

  if (resolvedDeviceResult.error) return { error: resolvedDeviceResult.error.message };
  if (commandResult.error) return { error: commandResult.error.message };

  await broadcastDeviceCommands([deviceId], "sync_now");

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: "update_device_display",
    entityType: "device",
    metadata: { deviceId, deviceName: device.name, ...update },
  });

  revalidatePath("/client");
  return { success: true };
}

/**
 * Save custom per-screen content assignments (Different Content mode).
 */
export async function savePerScreenAssignmentsAction(assignments: DifferentAssignments) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const account = await getOrganizationQuota(member.org_id);
  if (account?.planStatus === "suspended") {
    return { error: "Account suspended. Playback controls are disabled." };
  }

  const deviceIds = Object.keys(assignments || {});
  if (deviceIds.length === 0) return { error: "No screen assignments provided." };

  const admin = createAdminClient();
  const { data: validDevices, error: validDevicesError } = await admin
    .from("devices")
    .select("id")
    .eq("org_id", member.org_id)
    .in("id", deviceIds);
  if (validDevicesError) {
    return { error: `Screen lookup failed: ${validDevicesError.message}` };
  }
  const validSet = new Set((validDevices ?? []).map((d) => d.id));
  const filtered: Record<string, string[]> = {};
  for (const [id, mediaIds] of Object.entries(assignments)) {
    if (validSet.has(id) && Array.isArray(mediaIds) && mediaIds.length > 0) {
      filtered[id] = mediaIds;
    }
  }
  if (Object.keys(filtered).length === 0) {
    return { error: "Select at least one ad for a valid screen." };
  }

  const res = await applyDifferentContentToScreens(member.org_id, filtered);
  if (!res.ok) return { error: res.error || "Failed to save assignments." };

  // Start playback on those screens with their custom playlists.
  const targetIds = Object.keys(filtered);
  const nowIso = new Date().toISOString();
  const commands: Array<Record<string, unknown>> = [];
  for (const id of targetIds) {
    commands.push({
      org_id: member.org_id,
      device_id: id,
      type: "play",
      payload: { triggeredBy: "client_save_per_screen", startedAt: nowIso },
      status: "pending",
      created_by: user.id,
    });
    commands.push({
      org_id: member.org_id,
      device_id: id,
      type: "sync_now",
      payload: { triggeredBy: "client_save_per_screen" },
      status: "pending",
      created_by: user.id,
    });
  }

  await Promise.all([
    admin
      .from("devices")
      .update({ kiosk_active: true, kiosk_desired: true, paused: false })
      .eq("org_id", member.org_id)
      .in("id", targetIds),
    admin.from("device_commands").insert(commands),
  ]);

  await broadcastDeviceCommands(targetIds, "play");

  revalidatePath("/client");
  return { success: true, count: targetIds.length };
}

/**
 * Get playlist summaries for client screens (for UI polling).
 */
export async function getClientScreenSummariesAction(deviceIds: string[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Authentication required." };

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (memberError) {
    return { error: `Organization lookup failed: ${memberError.message}` };
  }
  if (!member) return { error: "Organization not found." };

  const ids = Array.from(new Set((deviceIds || []).filter(Boolean)));
  if (ids.length === 0) return { summaries: {} };

  const admin = createAdminClient();
  const { data: validDevices, error: validDevicesError } = await admin
    .from("devices")
    .select("id")
    .eq("org_id", member.org_id)
    .in("id", ids);
  if (validDevicesError) {
    return { error: `Screen lookup failed: ${validDevicesError.message}` };
  }
  const validIds = (validDevices ?? []).map((d) => d.id);
  const summaries = await getScreenPlaylistSummaries(member.org_id, validIds);
  return { summaries };
}
