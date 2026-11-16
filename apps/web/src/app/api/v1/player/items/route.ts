import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerUserClient } from "@/lib/supabase/server";
import { verifyDeviceToken } from "@/lib/device/auth";
import { defaultStorageProvider } from "@/lib/storage/provider";
import { getSyncMetaFromHardwareInfo, getTickerFromHardwareInfo } from "@/lib/media/client-ads";

export const dynamic = "force-dynamic";

interface PlayerItem {
  id: string;
  title: string;
  type: "image" | "video" | "website";
  url: string;
  poster?: string;
  durationSeconds: number;
  duration_ms?: number;
  fit_mode?: "contain" | "cover";
  order_index?: number;
}

function toEpochMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const adminSupabase = createAdminClient();

    let orgId: string | null = null;
    let orgName = "AdScreen Network";
    let deviceName = "Standee Display";
    let isPaused = false;
    let kioskDesired = true;
    let targetDeviceId: string | null = null;
    let targetGroupId: string | null = null;
    let hardwareInfo: unknown = null;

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

      const { data: devRecord } = await adminSupabase
        .from("devices")
        .select("id, name, paused, kiosk_desired, group_id, hardware_info")
        .eq("id", targetDeviceId)
        .eq("org_id", orgId)
        .single();

      if (devRecord) {
        isPaused = !!devRecord.paused;
        kioskDesired = devRecord.kiosk_desired !== false;
        targetGroupId = devRecord.group_id;
        hardwareInfo = devRecord.hardware_info ?? hardwareInfo;
      }

      const { data: orgData } = await adminSupabase
        .from("organizations")
        .select("name")
        .eq("id", orgId)
        .maybeSingle();
      if (orgData?.name) orgName = orgData.name;
    } else {
      const userSupabase = await createServerUserClient();
      const {
        data: { user },
      } = await userSupabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          {
            error: "UNPAIRED",
            message:
              "Standee device is not paired. Please enter your pairing code on screen.",
            items: [],
          },
          { status: 401 }
        );
      }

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
      orgName =
        (member.organizations as { name?: string } | null)?.name || orgName;

      // Preview: if a specific device is requested, honor its assignment.
      const requestedDeviceId = req.nextUrl.searchParams.get("device_id");
      if (requestedDeviceId) {
        const { data: devRecord } = await adminSupabase
          .from("devices")
          .select("id, name, paused, kiosk_desired, group_id, hardware_info")
          .eq("id", requestedDeviceId)
          .eq("org_id", orgId)
          .maybeSingle();
        if (devRecord) {
          targetDeviceId = devRecord.id;
          deviceName = devRecord.name || deviceName;
          isPaused = !!devRecord.paused;
          kioskDesired = devRecord.kiosk_desired !== false;
          targetGroupId = devRecord.group_id;
          hardwareInfo = devRecord.hardware_info;
        }
      }
    }

    // Resolve playlist strictly per-device: active campaign targeting device/group,
    // else device fallback playlist. No org-wide latest/raw-media fallbacks.
    let targetPlaylistId: string | null = null;
    const nowIso = new Date().toISOString();

    if (targetDeviceId) {
      const { data: campaignAssigns } = await adminSupabase
        .from("campaign_assignments")
        .select(
          "campaign_id, campaigns(id, playlist_id, status, starts_at, ends_at)"
        )
        .or(
          `device_id.eq.${targetDeviceId}${
            targetGroupId ? `,group_id.eq.${targetGroupId}` : ""
          }`
        )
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
          if (
            camp &&
            camp.status === "active" &&
            camp.starts_at <= nowIso &&
            (!camp.ends_at || camp.ends_at >= nowIso)
          ) {
            targetPlaylistId = camp.playlist_id;
            break;
          }
        }
      }

      if (!targetPlaylistId) {
        const { data: fallback } = await adminSupabase
          .from("device_fallback_playlists")
          .select("playlist_id")
          .eq("device_id", targetDeviceId)
          .maybeSingle();
        if (fallback?.playlist_id) targetPlaylistId = fallback.playlist_id;
      }
    }

    const resolvedItems: PlayerItem[] = [];

    if (targetPlaylistId) {
      const { data: playlistItems } = await adminSupabase
        .from("playlist_items")
        .select(
          `
          id,
          position,
          duration_seconds,
          fit,
          transition,
          media_assets (
            id,
            title,
            type,
            storage_path,
            url,
            duration_ms,
            mime_type
          )
        `
        )
        .eq("playlist_id", targetPlaylistId)
        .order("position", { ascending: true });

      if (playlistItems && playlistItems.length > 0) {
        for (let index = 0; index < playlistItems.length; index++) {
          const item = playlistItems[index] as any;
          const asset = item.media_assets as {
            id: string;
            title: string;
            type: string;
            storage_path?: string | null;
            url?: string | null;
            duration_ms?: number | null;
          } | null;
          if (!asset) continue;

          let finalUrl = asset.url as string | null | undefined;
          if (asset.storage_path) {
            const publicUrl = defaultStorageProvider.getPublicDownloadUrl(
              asset.storage_path
            );
            if (publicUrl) {
              finalUrl = publicUrl;
            } else {
              try {
                finalUrl = await defaultStorageProvider.getSignedDownloadUrl(
                  asset.storage_path,
                  3600
                );
              } catch (e) {
                console.warn(
                  `Failed to sign download URL for asset ${asset.id}:`,
                  e
                );
                continue;
              }
            }
          }
          if (!finalUrl) continue;

          const durationSec =
            item.duration_seconds ||
            (asset.duration_ms
              ? Math.round(asset.duration_ms / 1000)
              : asset.type === "video"
              ? 15
              : 10);
          const dur = durationSec > 0 ? durationSec : 10;

          resolvedItems.push({
            id: asset.id,
            title: asset.title,
            type: asset.type === "video" ? "video" : "image",
            url: finalUrl,
            durationSeconds: dur,
            duration_ms: dur * 1000,
            fit_mode: item.fit === "cover" ? "cover" : "contain",
            order_index: index,
          });
        }
      }
    }

    const syncMeta = getSyncMetaFromHardwareInfo(hardwareInfo);
    const ticker = getTickerFromHardwareInfo(hardwareInfo);

    if (resolvedItems.length === 0) {
      return NextResponse.json({
        mode: "idle",
        isPaused,
        kioskDesired,
        orgName,
        deviceName,
        items: [],
        server_now_ms: Date.now(),
        sync_group_id: syncMeta.syncGroupId,
        playlist_started_at_ms: toEpochMs(syncMeta.playlistStartedAt),
        ticker,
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
      server_now_ms: Date.now(),
      sync_group_id: syncMeta.syncGroupId,
      playlist_started_at_ms: toEpochMs(syncMeta.playlistStartedAt),
      ticker,
    });
  } catch (err: unknown) {
    console.error("Player items API error:", err);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message:
          err instanceof Error ? err.message : "Error loading player manifest",
        items: [],
      },
      { status: 500 }
    );
  }
}
