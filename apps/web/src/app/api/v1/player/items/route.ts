import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerUserClient } from "@/lib/supabase/server";
import { verifyDeviceToken } from "@/lib/device/auth";
import { defaultStorageProvider } from "@/lib/storage/provider";

export const dynamic = "force-dynamic";

interface PlayerItem {
  id: string;
  title: string;
  type: "image" | "video" | "website";
  url: string;
  poster?: string;
  durationSeconds: number;
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const deviceIdHeader = req.headers.get("x-device-id");
    const adminSupabase = createAdminClient();

    let orgId: string | null = null;
    let orgName = "AdScreen Network";
    let deviceName = "Standee Display";
    let isPaused = false;
    let kioskDesired = true;
    let targetDeviceId: string | null = null;
    let targetGroupId: string | null = null;

    // 1. Check if authenticated as a registered Standby Device
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const authResult = await verifyDeviceToken(req);
      if ("error" in authResult) {
        return NextResponse.json(
          {
            error: authResult.error.code,
            message: authResult.error.message,
            items: [],
          },
          { status: authResult.error.status }
        );
      }

      targetDeviceId = authResult.device.id;
      orgId = authResult.device.org_id;
      deviceName = authResult.device.name || "Standee Screen";

      // Fetch full device & org details
      const { data: devRecord } = await adminSupabase
        .from("devices")
        .select("id, name, paused, kiosk_desired, group_id")
        .eq("id", targetDeviceId)
        .eq("org_id", orgId)
        .single();

      if (devRecord) {
        isPaused = !!devRecord.paused;
        kioskDesired = devRecord.kiosk_desired !== false;
        targetGroupId = devRecord.group_id;
      }

      const { data: orgData } = await adminSupabase
        .from("organizations")
        .select("name")
        .eq("id", orgId)
        .maybeSingle();

      if (orgData?.name) {
        orgName = orgData.name;
      }
    } else {
      // 2. Check if accessed from authenticated web session (e.g. Dashboard preview)
      const userSupabase = await createServerUserClient();
      const {
        data: { user },
      } = await userSupabase.auth.getUser();

      if (!user) {
        // UNPAIRED STANDALONE DEVICE: Never return marketing videos. Return 401 UNPAIRED.
        return NextResponse.json(
          {
            error: "UNPAIRED",
            message: "Standee device is not paired. Please enter your pairing code on screen.",
            items: [],
          },
          { status: 401 }
        );
      }

      // Resolve user's organization
      const { data: member } = await userSupabase
        .from("org_members")
        .select("org_id, organizations(name)")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();

      if (!member) {
        return NextResponse.json(
          {
            error: "NO_ORGANIZATION",
            message: "No organization associated with this account.",
            items: [],
          },
          { status: 403 }
        );
      }

      orgId = member.org_id;
      orgName = (member.organizations as { name?: string } | null)?.name || orgName;
    }

    // 3. Resolve assigned playlist for this device
    let targetPlaylistId: string | null = null;
    const nowIso = new Date().toISOString();

    if (targetDeviceId) {
      // Check active campaigns assigned directly to this device or its group
      const { data: campaignAssigns } = await adminSupabase
        .from("campaign_assignments")
        .select("campaign_id, campaigns(id, playlist_id, status, starts_at, ends_at)")
        .or(`device_id.eq.${targetDeviceId}${targetGroupId ? `,group_id.eq.${targetGroupId}` : ""}`)
        .order("created_at", { ascending: false });

      if (campaignAssigns && campaignAssigns.length > 0) {
        for (const assign of campaignAssigns) {
          const camp = assign.campaigns as unknown as {
            id: string;
            playlist_id: string;
            status: string;
            starts_at: string;
            ends_at?: string | null;
          } | null;

          if (camp && camp.status === "active" && camp.starts_at <= nowIso && (!camp.ends_at || camp.ends_at >= nowIso)) {
            targetPlaylistId = camp.playlist_id;
            break;
          }
        }
      }

      // Check fallback playlist if no active campaign
      if (!targetPlaylistId) {
        const { data: fallback } = await adminSupabase
          .from("device_fallback_playlists")
          .select("playlist_id")
          .eq("device_id", targetDeviceId)
          .maybeSingle();

        if (fallback?.playlist_id) {
          targetPlaylistId = fallback.playlist_id;
        }
      }
    }

    // If no device-specific assignment, check most recent playlist in this organization
    if (!targetPlaylistId && orgId) {
      const { data: latestPlaylist } = await adminSupabase
        .from("playlists")
        .select("id")
        .eq("org_id", orgId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestPlaylist?.id) {
        targetPlaylistId = latestPlaylist.id;
      }
    }

    const resolvedItems: PlayerItem[] = [];

    // 4. Fetch playlist items if a playlist is active
    if (targetPlaylistId) {
      const { data: playlistItems } = await adminSupabase
        .from("playlist_items")
        .select(`
          id,
          position,
          duration_seconds,
          media_assets (
            id,
            title,
            type,
            storage_path,
            url,
            duration_ms
          )
        `)
        .eq("playlist_id", targetPlaylistId)
        .order("position", { ascending: true });

      if (playlistItems && playlistItems.length > 0) {
        for (const item of playlistItems) {
          const asset = item.media_assets as unknown as {
            id: string;
            title: string;
            type: string;
            storage_path?: string | null;
            url?: string | null;
            duration_ms?: number | null;
          } | null;

          if (!asset) continue;

          let finalUrl = asset.url;
          if (asset.storage_path) {
            try {
              finalUrl = await defaultStorageProvider.getSignedDownloadUrl(asset.storage_path, 86400);
            } catch (e) {
              console.warn(`Failed to sign download URL for asset ${asset.id}:`, e);
              continue;
            }
          }

          if (!finalUrl) continue;

          const durationSec = item.duration_seconds || (asset.duration_ms ? Math.round(asset.duration_ms / 1000) : asset.type === "video" ? 15 : 10);

          resolvedItems.push({
            id: asset.id,
            title: asset.title,
            type: asset.type === "video" ? "video" : "image",
            url: finalUrl,
            durationSeconds: durationSec > 0 ? durationSec : 10,
          });
        }
      }
    }

    // 5. If no playlist items, check recent raw media assets uploaded for this organization
    if (resolvedItems.length === 0 && orgId) {
      const { data: rawAssets } = await adminSupabase
        .from("media_assets")
        .select("id, title, type, storage_path, url, duration_ms")
        .eq("org_id", orgId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(10);

      if (rawAssets && rawAssets.length > 0) {
        for (const asset of rawAssets) {
          let finalUrl = asset.url;
          if (asset.storage_path) {
            try {
              finalUrl = await defaultStorageProvider.getSignedDownloadUrl(asset.storage_path, 86400);
            } catch (e) {
              console.warn(`Failed to sign download URL for asset ${asset.id}:`, e);
              continue;
            }
          }

          if (!finalUrl) continue;

          const durationSec = asset.duration_ms ? Math.round(asset.duration_ms / 1000) : asset.type === "video" ? 15 : 10;

          resolvedItems.push({
            id: asset.id,
            title: asset.title,
            type: asset.type === "video" ? "video" : "image",
            url: finalUrl,
            durationSeconds: durationSec > 0 ? durationSec : 10,
          });
        }
      }
    }

    // 6. Return response
    if (resolvedItems.length === 0) {
      return NextResponse.json({
        mode: "idle",
        isPaused,
        kioskDesired,
        orgName,
        deviceName,
        items: [],
        message: "Screen connected and waiting for ads.",
      });
    }

    return NextResponse.json({
      mode: isPaused ? "paused" : !kioskDesired ? "idle" : "live",
      isPaused,
      kioskDesired,
      orgName,
      deviceName,
      items: resolvedItems,
    });
  } catch (err: unknown) {
    console.error("Player items API error:", err);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Error loading player manifest",
        items: [],
      },
      { status: 500 }
    );
  }
}
