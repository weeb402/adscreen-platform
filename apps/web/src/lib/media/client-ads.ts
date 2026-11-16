import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The Client Portal intentionally exposes a single, zero-configuration ad loop.
 * Every active media asset in the organization belongs to that loop, and each
 * paired screen falls back to it when no campaign targets the device.
 */
export const CLIENT_ADS_PLAYLIST_NAME = "Client Ads Loop";

export type ClientAdManifestItem = {
  id: string;
  media_id: string;
  type: "image" | "video";
  title: string;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string | null;
  duration_ms: number;
  duration_seconds: number;
  fit_mode: "contain";
  order_index: number;
  transition: "fade";
  url: null;
};

export type ClientPlaylistSyncResult = {
  playlistId: string | null;
  itemCount: number;
  error?: string;
};

type MediaRow = {
  id: string;
  type: string;
  title: string;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string | null;
  duration_ms: number | null;
  created_at: string;
};

type PlaylistItemRow = {
  media_id: string;
  position: number;
  duration_seconds: number | null;
  fit: string;
  transition: string;
};

function toManifestItem(media: MediaRow, index: number): ClientAdManifestItem {
  const durationMs =
    typeof media.duration_ms === "number" && media.duration_ms > 0
      ? Math.round(media.duration_ms)
      : media.type === "video"
        ? 15000
        : 10000;

  return {
    id: media.id,
    media_id: media.id,
    type: media.type === "video" ? "video" : "image",
    title: media.title,
    storage_path: media.storage_path,
    mime_type: media.mime_type,
    size_bytes: media.size_bytes,
    sha256: media.sha256,
    duration_ms: durationMs,
    duration_seconds: Math.max(1, Math.round(durationMs / 1000)),
    fit_mode: "contain",
    order_index: index,
    transition: "fade",
    url: null,
  };
}

/**
 * Builds canonical manifest items straight from the organization's active
 * media library. Used as a last-resort fallback when the stored procedure
 * cannot resolve a playlist (for example on a database that predates the
 * Client Ads Loop assignment).
 */
export async function buildClientAdManifestItems(
  orgId: string
): Promise<ClientAdManifestItem[]> {
  const admin = createAdminClient();
  const { data: assets, error } = await admin
    .from("media_assets")
    .select(
      "id, type, title, storage_path, mime_type, size_bytes, sha256, duration_ms, created_at"
    )
    .eq("org_id", orgId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error || !assets) return [];
  return (assets as MediaRow[]).map((media, index) => toManifestItem(media, index));
}

/**
 * Keeps the organization's implicit ad loop in sync with its media library and
 * assigns it as the fallback playlist for every screen (or the supplied subset).
 *
 * This is idempotent and safe to call from manifest polling, uploads, deletes,
 * and the START ADS action.
 */
export async function syncClientAdPlaylist(
  orgId: string,
  options: { deviceIds?: string[] } = {}
): Promise<ClientPlaylistSyncResult> {
  const admin = createAdminClient();

  const { data: assets, error: assetsError } = await admin
    .from("media_assets")
    .select(
      "id, type, title, storage_path, mime_type, size_bytes, sha256, duration_ms, created_at"
    )
    .eq("org_id", orgId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (assetsError) {
    return { playlistId: null, itemCount: 0, error: assetsError.message };
  }

  const mediaRows = (assets || []) as MediaRow[];
  if (mediaRows.length === 0) {
    return { playlistId: null, itemCount: 0 };
  }

  const { data: existingPlaylist, error: playlistError } = await admin
    .from("playlists")
    .select("id")
    .eq("org_id", orgId)
    .eq("name", CLIENT_ADS_PLAYLIST_NAME)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (playlistError) {
    return { playlistId: null, itemCount: 0, error: playlistError.message };
  }

  let playlistId = existingPlaylist?.id as string | undefined;

  if (!playlistId) {
    const { data: created, error: createError } = await admin
      .from("playlists")
      .insert({
        org_id: orgId,
        name: CLIENT_ADS_PLAYLIST_NAME,
        description:
          "Automatic loop containing every active ad uploaded in the Client Portal.",
      })
      .select("id")
      .single();

    if (createError || !created) {
      return {
        playlistId: null,
        itemCount: 0,
        error: createError?.message || "Could not create the organization playlist.",
      };
    }
    playlistId = created.id as string;
  }

  const { data: existingItems, error: itemsError } = await admin
    .from("playlist_items")
    .select("media_id, position, duration_seconds, fit, transition")
    .eq("playlist_id", playlistId)
    .order("position", { ascending: true });

  if (itemsError) {
    return { playlistId, itemCount: 0, error: itemsError.message };
  }

  const desired = mediaRows.map((media, index) => ({
    media,
    position: index,
    durationSeconds: toManifestItem(media, index).duration_seconds,
  }));

  const current = (existingItems || []) as PlaylistItemRow[];
  const isInSync =
    current.length === desired.length &&
    desired.every((entry, index) => {
      const item = current[index];
      return (
        item?.media_id === entry.media.id &&
        item.position === entry.position &&
        Number(item.duration_seconds || 0) === entry.durationSeconds &&
        item.fit === "contain" &&
        item.transition === "fade"
      );
    });

  if (!isInSync) {
    // Delete first: playlist_items.media_id is ON DELETE RESTRICT, while
    // (playlist_id, position) is unique. Replacing the set wholesale avoids
    // both constraint conflicts and stale rows.
    const { error: deleteError } = await admin
      .from("playlist_items")
      .delete()
      .eq("playlist_id", playlistId);

    if (deleteError) {
      return { playlistId, itemCount: current.length, error: deleteError.message };
    }

    const { error: insertError } = await admin.from("playlist_items").insert(
      desired.map(({ media, position, durationSeconds }) => ({
        playlist_id: playlistId,
        org_id: orgId,
        media_id: media.id,
        position,
        duration_seconds: durationSeconds,
        fit: "contain",
        transition: "fade",
      }))
    );

    if (insertError) {
      return { playlistId, itemCount: 0, error: insertError.message };
    }
  }

  let targetDeviceIds = (options.deviceIds || []).filter(Boolean);
  if (targetDeviceIds.length === 0) {
    const { data: devices, error: devicesError } = await admin
      .from("devices")
      .select("id")
      .eq("org_id", orgId);

    if (devicesError) {
      return { playlistId, itemCount: desired.length, error: devicesError.message };
    }
    targetDeviceIds = (devices || []).map((device) => device.id as string);
  }

  if (targetDeviceIds.length > 0) {
    const { error: fallbackError } = await admin
      .from("device_fallback_playlists")
      .upsert(
        targetDeviceIds.map((deviceId) => ({
          device_id: deviceId,
          playlist_id: playlistId,
        })),
        { onConflict: "device_id" }
      );

    if (fallbackError) {
      return {
        playlistId,
        itemCount: desired.length,
        error: fallbackError.message,
      };
    }
  }

  return { playlistId, itemCount: desired.length };
}

/**
 * Removes every playlist reference to a media asset before the asset row is
 * deleted (the FK is ON DELETE RESTRICT).
 */
export async function removeMediaFromClientPlaylists(
  orgId: string,
  mediaId: string
): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("playlist_items")
    .delete()
    .eq("org_id", orgId)
    .eq("media_id", mediaId);
}
