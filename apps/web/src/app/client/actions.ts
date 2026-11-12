"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePairingCodeForClient, logAuditEvent } from "@/lib/db/saas-store";
import {
  checkStorageCapacity,
  getOrganizationQuota,
} from "@/lib/db/quotas";
import { verifyMagicBytes, validateFileSize, validateMimeType } from "@/lib/media/validation";
import { broadcastDeviceCommand, broadcastDeviceCommands } from "@/lib/device/broadcast";
import crypto from "node:crypto";

/**
 * Client Action: Generate single-use 8-character pairing code
 */
export async function generatePairingCodeAction(deviceName?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) return { error: "Organization not found." };

  const res = await generatePairingCodeForClient(member.org_id, deviceName);
  if (res.error) return { error: res.error };

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: "pairing_code_generated",
    entityType: "device",
    metadata: { code: res.code },
  });

  return res;
}

/**
 * Client Action: High-Resolution Media Upload (Original Quality, Magic Bytes Checked)
 */
export async function uploadMediaAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) return { error: "Organization not found." };

  const file = formData.get("file") as File;
  const width = parseInt(formData.get("width") as string) || null;
  const height = parseInt(formData.get("height") as string) || null;
  const durationSec = parseInt(formData.get("durationSec") as string) || 10;

  if (!file) return { error: "No file provided." };

  // 1. File size check: Max 25 MB (26214400 bytes)
  const MAX_FILE_SIZE = 26214400;
  const sizeCheck = validateFileSize(file.size, MAX_FILE_SIZE);
  if (!sizeCheck.valid) return { error: sizeCheck.error };

  // 2. MIME type check: JPG, PNG, WebP, MP4
  const mime = file.type.toLowerCase();
  const allowedMimes = ["image/jpeg", "image/png", "image/webp", "video/mp4"];
  if (!allowedMimes.includes(mime)) {
    return { error: `Unsupported file format '${mime}'. Allowed formats: JPG, PNG, WebP, MP4.` };
  }

  const quota = await checkStorageCapacity(member.org_id, file.size);
  if (!quota.ok) {
    return { error: quota.error, code: quota.code };
  }

  // 3. Magic Bytes Inspection on file buffer
  const arrayBuffer = await file.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);
  const isMagicValid = verifyMagicBytes(buffer, mime);
  if (!isMagicValid) {
    return { error: "Security validation failed: File content does not match reported extension." };
  }

  // 4. Upload original buffer to Supabase Storage (per-client folder)
  const admin = createAdminClient();
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uniqueKey = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${sanitizedName}`;
  const storagePath = `${member.org_id}/${uniqueKey}`;

  const { error: uploadErr } = await admin.storage
    .from("media")
    .upload(storagePath, buffer, {
      contentType: mime,
      upsert: false,
    });

  if (uploadErr) {
    return { error: `Storage upload failed: ${uploadErr.message}` };
  }

  // 5. Insert into media_assets table
  const isVideo = mime.startsWith("video/");
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const { data: mediaRow, error: dbErr } = await admin
    .from("media_assets")
    .insert({
      org_id: member.org_id,
      title: file.name.replace(/\.[^/.]+$/, ""),
      type: isVideo ? "video" : "image",
      storage_path: storagePath,
      mime_type: mime,
      size_bytes: file.size,
      sha256,
      width,
      height,
      duration_ms: (durationSec > 0 ? durationSec : isVideo ? 15 : 10) * 1000,
      created_by: user.id,
    })
    .select()
    .single();

  if (dbErr || !mediaRow) {
    await admin.storage.from("media").remove([storagePath]);
    return { error: `Database entry failed: ${dbErr?.message}` };
  }

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: "media_uploaded",
    entityType: "media",
    entityId: mediaRow.id,
    metadata: { filename: file.name, size: file.size, mime },
  });

  revalidatePath("/client");

  return {
    success: true,
    media: {
      id: mediaRow.id,
      title: mediaRow.title,
      type: mediaRow.type,
      storage_path: mediaRow.storage_path,
      size_bytes: mediaRow.size_bytes,
      width,
      height,
      duration_sec: durationSec,
    },
  };
}

/**
 * Client Action: Delete own media asset
 */
export async function deleteClientMediaAction(mediaId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) return { error: "Organization not found." };

  const admin = createAdminClient();

  // Verify ownership (IDOR check)
  const { data: asset } = await admin
    .from("media_assets")
    .select("id, org_id, storage_path")
    .eq("id", mediaId)
    .eq("org_id", member.org_id)
    .maybeSingle();

  if (!asset) {
    return { error: "Media item not found or permission denied." };
  }

  // Delete from storage
  if (asset.storage_path) {
    await admin.storage.from("media").remove([asset.storage_path]);
  }

  // Delete from DB
  await admin.from("media_assets").delete().eq("id", mediaId).eq("org_id", member.org_id);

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

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) return { error: "Organization not found." };

  const cleanDuration = Math.min(60, Math.max(5, durationSec));
  const admin = createAdminClient();

  await admin
    .from("media_assets")
    .update({ duration_ms: cleanDuration * 1000 })
    .eq("id", mediaId)
    .eq("org_id", member.org_id);

  return { success: true, durationSec: cleanDuration };
}

/**
 * Client Action: Control Playback (Start / Pause / Resume / Stop) with strict org_id scoping
 */
export async function controlClientPlaybackAction(
  deviceIds: string[],
  commandType: "start" | "pause" | "resume" | "stop"
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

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

  // IDOR Protection: verify all devices belong to this client's org
  const { data: validDevices } = await admin
    .from("devices")
    .select("id, name")
    .eq("org_id", member.org_id)
    .in("id", uniqueDeviceIds);

  if (!validDevices || validDevices.length === 0) {
    return { error: "No valid screens found for your account." };
  }

  const targetIds = validDevices.map((d) => d.id);
  const nowIso = new Date().toISOString();

  // Canonical command types accepted by the public.command_type enum.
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

  // Starting playback also forces a fresh manifest sync so newly added media
  // is picked up immediately.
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
