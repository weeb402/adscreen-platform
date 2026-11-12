"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { defaultStorageProvider } from "@/lib/storage/provider";
import { requireOrgScope, requireRole } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/db/saas-store";
import { checkStorageCapacity } from "@/lib/db/quotas";
import {
  validateFileSize,
  validateMimeType,
  validateSignageUrl,
  validateInstagramUrl,
} from "@/lib/media/validation";

export async function getSignedUploadUrl(filename: string, mimeType: string, sizeBytes: number) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required." };
  }

  // Get active organization membership
  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!member || !["editor", "admin", "owner"].includes(member.role)) {
    return { error: "Permission denied: Requires editor or higher role." };
  }

  // Check upload size and mime type
  const sizeCheck = validateFileSize(sizeBytes);
  if (!sizeCheck.valid) return { error: sizeCheck.error };

  const mimeCheck = validateMimeType(mimeType);
  if (!mimeCheck.valid) return { error: mimeCheck.error };

  const quota = await checkStorageCapacity(member.org_id, sizeBytes);
  if (!quota.ok) {
    return { error: quota.error, code: quota.code };
  }

  try {
    const result = await defaultStorageProvider.createSignedUploadUrl(member.org_id, filename);
    return { data: result, orgId: member.org_id };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to obtain upload URL";
    return { error: message };
  }
}

export async function finalizeMediaUpload(params: {
  title: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  width?: number;
  height?: number;
  durationMs?: number;
  categoryId?: string;
}) {
  const storagePath = (params.storagePath || "").trim();

  // Storage paths are always `<org_id>/<filename>`; derive the org from the
  // path and verify the caller belongs to it. This prevents a caller from
  // registering an asset against another tenant's object.
  const [pathOrgId] = storagePath.split("/");
  if (!pathOrgId || storagePath.split("/").length < 2 || storagePath.includes("..")) {
    return { error: "Invalid storage path." };
  }

  const scope = await requireOrgScope(pathOrgId, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  if (!scope.orgId || !storagePath.startsWith(`${scope.orgId}/`)) {
    return { error: "Storage path does not belong to your organization." };
  }
  const orgId = scope.orgId;

  const sizeCheck = validateFileSize(params.sizeBytes);
  if (!sizeCheck.valid) return { error: sizeCheck.error };

  const mimeCheck = validateMimeType(params.mimeType);
  if (!mimeCheck.valid) return { error: mimeCheck.error };

  const quota = await checkStorageCapacity(orgId, params.sizeBytes);
  if (!quota.ok) {
    return { error: quota.error, code: quota.code };
  }

  const admin = createAdminClient();

  // Ensure an optional category belongs to the same org.
  if (params.categoryId) {
    const { data: category } = await admin
      .from("media_categories")
      .select("id, org_id")
      .eq("id", params.categoryId)
      .eq("org_id", scope.orgId)
      .maybeSingle();

    if (!category) {
      return { error: "Media category does not belong to your organization." };
    }
  }

  const isVideo = params.mimeType.startsWith("video/");
  const mediaType = isVideo ? "video" : "image";

  const { data, error } = await admin
    .from("media_assets")
    .insert({
      org_id: scope.orgId,
      type: mediaType,
      title: params.title.trim() || "Untitled Asset",
      category_id: params.categoryId || null,
      storage_path: storagePath,
      mime_type: params.mimeType,
      size_bytes: params.sizeBytes,
      sha256: params.sha256 || null,
      width: params.width || null,
      height: params.height || null,
      duration_ms: params.durationMs || (isVideo ? 10000 : null),
      created_by: scope.user.id,
    })
    .select()
    .single();

  if (error) {
    await defaultStorageProvider.deleteFile(storagePath).catch(() => undefined);
    return { error: error.message };
  }

  await logAuditEvent({
    orgId: scope.orgId || pathOrgId,
    actorEmail: scope.user.email || "operator",
    action: "media_upload_finalized",
    entityType: "media",
    entityId: data.id,
    metadata: { storagePath, mimeType: params.mimeType, sizeBytes: params.sizeBytes },
  });

  revalidatePath("/media");
  return { data };
}

export async function createWebsiteAsset(params: {
  title: string;
  url: string;
  durationSeconds: number;
  categoryId?: string;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required." };
  }

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!member || !["editor", "admin", "owner"].includes(member.role)) {
    return { error: "Permission denied: Requires editor role." };
  }

  // Validate URL with SSRF checks
  const urlCheck = validateSignageUrl(params.url, false);
  if (!urlCheck.valid || !urlCheck.url) {
    return { error: urlCheck.error };
  }

  const durationSec = Math.max(5, Math.min(3600, params.durationSeconds || 15));

  const { data, error } = await supabase
    .from("media_assets")
    .insert({
      org_id: member.org_id,
      type: "website",
      title: params.title.trim() || "Web Slide",
      category_id: params.categoryId || null,
      mime_type: "text/html",
      url: urlCheck.url,
      duration_ms: durationSec * 1000,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/media");
  return { data };
}

export async function createInstagramAsset(params: {
  title: string;
  instagramUrl: string;
  rightsConfirmed: boolean;
  categoryId?: string;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required." };
  }

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!member || !["editor", "admin", "owner"].includes(member.role)) {
    return { error: "Permission denied: Requires editor role." };
  }

  if (!params.rightsConfirmed) {
    return { error: "You must confirm that you have rights or permission to display this Instagram content." };
  }

  const instaCheck = validateInstagramUrl(params.instagramUrl);
  if (!instaCheck.valid || !instaCheck.cleanUrl) {
    return { error: instaCheck.error };
  }

  const { data, error } = await supabase
    .from("media_assets")
    .insert({
      org_id: member.org_id,
      type: "instagram",
      title: params.title.trim() || "Instagram Post",
      category_id: params.categoryId || null,
      mime_type: "text/html",
      instagram_url: instaCheck.cleanUrl,
      rights_confirmed: true,
      rights_confirmed_by: user.id,
      duration_ms: 15000,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/media");
  return { data };
}

export async function deleteMediaAsset(mediaId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required." };
  }

  // Check if media is referenced by active playlists
  const { data: activeReferences, error: refError } = await supabase
    .from("playlist_items")
    .select("playlist_id, playlists(name)")
    .eq("media_id", mediaId);

  if (refError) {
    return { error: refError.message };
  }

  if (activeReferences && activeReferences.length > 0) {
    const playlistNames = activeReferences
      .map((r) => (r.playlists as { name?: string } | null)?.name || "Unknown")
      .join(", ");
    return {
      error: `Cannot delete: Media is actively used in playlist(s): ${playlistNames}. Remove it from playlists first.`,
    };
  }

  // Soft delete by setting deleted_at timestamp
  const { error } = await supabase
    .from("media_assets")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", mediaId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/media");
  return { success: true };
}

export async function createMediaCategory(name: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required." };
  }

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
    .from("media_categories")
    .insert({
      org_id: member.org_id,
      name: name.trim(),
    })
    .select()
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/media");
  return { data };
}

export async function removeMediaFromStandeeLoop(mediaId: string, playlistId?: string) {
  // Platform-role check only; the org role is enforced by requireOrgScope below.
  const caller = await requireRole();
  if (!caller.ok) return { error: caller.error };

  const admin = createAdminClient();

  // Resolve the asset's real organization from the database, never from the
  // caller's input.
  const { data: asset, error: assetError } = await admin
    .from("media_assets")
    .select("id, org_id, storage_path")
    .eq("id", mediaId)
    .maybeSingle();

  if (assetError) return { error: assetError.message };
  if (!asset) return { error: "Media asset not found." };

  const scope = await requireOrgScope(asset.org_id, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  if (playlistId) {
    const { data: playlist, error: playlistError } = await admin
      .from("playlists")
      .select("id, org_id")
      .eq("id", playlistId)
      .maybeSingle();

    if (playlistError) return { error: playlistError.message };
    if (!playlist || playlist.org_id !== asset.org_id) {
      return { error: "Playlist does not belong to this media asset's organization." };
    }

    const { error: removeError } = await admin
      .from("playlist_items")
      .delete()
      .eq("playlist_id", playlistId)
      .eq("media_id", mediaId)
      .eq("org_id", asset.org_id);

    if (removeError) return { error: removeError.message };
  }

  // Soft delete media asset, scoped to the verified org.
  const { error: deleteError } = await admin
    .from("media_assets")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", mediaId)
    .eq("org_id", asset.org_id);

  if (deleteError) return { error: deleteError.message };

  await logAuditEvent({
    orgId: asset.org_id,
    actorEmail: scope.user.email || "operator",
    action: "media_removed_from_standee_loop",
    entityType: "media",
    entityId: mediaId,
    metadata: { playlistId: playlistId || null },
  });

  revalidatePath("/dashboard");
  revalidatePath("/media");
  return { success: true };
}
