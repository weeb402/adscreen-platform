import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerUserClient } from "@/lib/supabase/server";
import { verifyDeviceToken } from "@/lib/device/auth";
import {
  resolveManifestForDevice,
  signManifestItems,
  toEpochMs,
  type ManifestItem,
} from "@/lib/player/manifest";

export const dynamic = "force-dynamic";

type PlayerItemType = "image" | "video" | "website" | "url" | "instagram";

type PlayerItem = {
  id: string;
  title: string;
  type: PlayerItemType;
  url: string;
  instagram_url?: string;
  poster?: string;
  durationSeconds: number;
  duration_ms?: number;
  fit_mode?: "contain" | "cover";
  order_index?: number;
  state: "playing";
};

const PLAYER_ITEM_TYPES = new Set<PlayerItemType>([
  "image",
  "video",
  "website",
  "url",
  "instagram",
]);

function toPlayerItem(item: ManifestItem, index: number): PlayerItem | null {
  const url = item.url || item.instagram_url;
  if (!url) return null;

  const type: PlayerItemType =
    typeof item.type === "string" &&
    PLAYER_ITEM_TYPES.has(item.type.toLowerCase() as PlayerItemType)
      ? (item.type.toLowerCase() as PlayerItemType)
      : "image";
  const durationMs =
    typeof item.duration_ms === "number" && item.duration_ms > 0
      ? Math.round(item.duration_ms)
      : 10_000;

  return {
    id: item.media_id || item.id || `item-${index}`,
    title: item.title || "Ad",
    type,
    url,
    ...(item.instagram_url ? { instagram_url: item.instagram_url } : {}),
    durationSeconds: Math.max(1, Math.round(durationMs / 1000)),
    duration_ms: durationMs,
    fit_mode: item.fit_mode === "cover" ? "cover" : "contain",
    order_index: typeof item.order_index === "number" ? item.order_index : index,
    state: "playing",
  };
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const adminSupabase = createAdminClient();

    let orgId: string | null = null;
    let orgName = "AdScreen Network";
    let deviceName = "Standee Display";
    let targetDeviceId: string | null = null;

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

      if (!member?.org_id) {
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

      const requestedDeviceId = req.nextUrl.searchParams.get("device_id");
      if (requestedDeviceId) {
        const { data: devRecord } = await adminSupabase
          .from("devices")
          .select("id, name")
          .eq("id", requestedDeviceId)
          .eq("org_id", orgId)
          .maybeSingle();
        if (devRecord) {
          targetDeviceId = devRecord.id;
          deviceName = devRecord.name || deviceName;
        }
      } else {
        // Preview without an explicit screen: use the first screen in the org
        // so the resolver still supplies the exact per-device playlist.
        const { data: firstDevice } = await adminSupabase
          .from("devices")
          .select("id, name")
          .eq("org_id", orgId)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (firstDevice) {
          targetDeviceId = firstDevice.id;
          deviceName = firstDevice.name || deviceName;
        }
      }
    }

    if (!targetDeviceId) {
      return NextResponse.json({
        mode: "idle",
        isPaused: false,
        kioskDesired: false,
        orgName,
        deviceName,
        items: [],
        state: "idle",
        server_now_ms: Date.now(),
        message: "Screen connected and waiting for ads.",
      });
    }

    const { data: orgData } = await adminSupabase
      .from("organizations")
      .select("name")
      .eq("id", orgId)
      .maybeSingle();
    if (orgData?.name) orgName = orgData.name;

    const resolved = await resolveManifestForDevice(targetDeviceId, orgId);
    const { manifest, syncMeta, ticker } = resolved;

    if (manifest.error) {
      return NextResponse.json(
        {
          error: manifest.error.code || "MANIFEST_ERROR",
          message: manifest.error.message || "Manifest error",
          items: [],
        },
        { status: 400 }
      );
    }

    if (manifest.device_id && manifest.device_id !== targetDeviceId) {
      return NextResponse.json(
        {
          error: "FORBIDDEN",
          message: "Manifest does not belong to this device",
          items: [],
        },
        { status: 403 }
      );
    }

    const signed = await signManifestItems(manifest.items || []);
    const items = signed
      .map((item, index) => toPlayerItem(item, index))
      .filter((item): item is PlayerItem => item !== null);

    const isPaused = Boolean(manifest.paused);
    const kioskDesired = manifest.kiosk_desired !== false;
    const state = isPaused ? "paused" : kioskDesired ? "playing" : "idle";

    return NextResponse.json({
      mode: state === "playing" ? "live" : state,
      state,
      isPaused,
      kioskDesired,
      orgName,
      deviceName,
      device_id: targetDeviceId,
      campaign_id: manifest.campaign_id ?? null,
      playlist_id: manifest.playlist_id ?? null,
      items,
      item_count: items.length,
      server_now_ms: Date.now(),
      sync_group_id: syncMeta.syncGroupId,
      playlist_started_at_ms: toEpochMs(syncMeta.playlistStartedAt),
      sync_epoch_ms: toEpochMs(syncMeta.playlistStartedAt),
      ticker,
      message: items.length === 0 ? "Screen connected and waiting for ads." : undefined,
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
