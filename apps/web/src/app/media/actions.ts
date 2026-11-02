"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { defaultStorageProvider } from "@/lib/storage/provider";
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

  const isVideo = params.mimeType.startsWith("video/");
  const mediaType = isVideo ? "video" : "image";

  const { data, error } = await supabase
    .from("media_assets")
    .insert({
      org_id: member.org_id,
      type: mediaType,
      title: params.title.trim() || "Untitled Asset",
      category_id: params.categoryId || null,
      storage_path: params.storagePath,
      mime_type: params.mimeType,
      size_bytes: params.sizeBytes,
      sha256: params.sha256 || null,
      width: params.width || null,
      height: params.height || null,
      duration_ms: params.durationMs || (isVideo ? 10000 : null),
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
