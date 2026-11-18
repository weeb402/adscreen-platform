import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAuditEvent } from "@/lib/db/saas-store";
import { getClientUploadContext } from "@/lib/media/upload";
import {
  activateAssignedScreens,
  applyDifferentContentToScreens,
  applySameContentToScreens,
} from "@/lib/media/client-ads";

export const dynamic = "force-dynamic";

type AssignBody = {
  mode?: "same" | "different";
  screenIds?: unknown;
  mediaIds?: unknown;
  assignments?: unknown;
};

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function parseAssignments(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string[]> = {};
  for (const [deviceId, mediaIds] of Object.entries(value as Record<string, unknown>)) {
    const ids = stringList(mediaIds);
    if (deviceId.trim() && ids.length > 0) {
      out[deviceId.trim()] = ids;
    }
  }
  return out;
}

/**
 * Canonical client assignment endpoint.
 *
 * Assigning media is not a fire-and-forget database write: this route verifies
 * tenant ownership, publishes the playlist/sync metadata, sets every target
 * screen to `playing`, queues an immediate play + sync_now command, and wakes
 * the devices over Realtime. As a result /api/v1/player/items,
 * /api/v1/player/sync, and /api/v1/device/manifest return the exact assigned
 * items with playable URLs as soon as this request succeeds.
 */
export async function POST(request: NextRequest) {
  const context = await getClientUploadContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const body = (await request.json().catch(() => null)) as AssignBody | null;
  if (!body) {
    return NextResponse.json({ error: "A JSON request body is required." }, { status: 400 });
  }

  const assignments = parseAssignments(body.assignments);
  const sameScreenIds = stringList(body.screenIds);
  const mode: "same" | "different" =
    body.mode === "different" || Object.keys(assignments).length > 0
      ? "different"
      : "same";

  const requestedDeviceIds =
    mode === "same" ? sameScreenIds : Object.keys(assignments);
  if (requestedDeviceIds.length === 0) {
    return NextResponse.json(
      { error: mode === "same" ? "Select at least one screen." : "No screen assignments provided." },
      { status: 400 }
    );
  }

  // Never trust device IDs supplied by a browser session.
  const admin = createAdminClient();
  const { data: deviceRows, error: deviceError } = await admin
    .from("devices")
    .select("id")
    .eq("org_id", context.orgId)
    .in("id", requestedDeviceIds);

  if (deviceError) {
    return NextResponse.json({ error: deviceError.message }, { status: 500 });
  }

  const validDeviceIds = new Set((deviceRows ?? []).map((row) => row.id as string));
  if (validDeviceIds.size === 0) {
    return NextResponse.json(
      { error: "No valid screens found for your account." },
      { status: 403 }
    );
  }

  const targetIds = requestedDeviceIds.filter((id) => validDeviceIds.has(id));

  if (mode === "same") {
    const mediaIds = stringList(body.mediaIds);
    if (mediaIds.length === 0) {
      return NextResponse.json({ error: "Select at least one ad to play." }, { status: 400 });
    }

    const assignment = await applySameContentToScreens(context.orgId, targetIds, mediaIds);
    if (!assignment.ok) {
      return NextResponse.json({ error: assignment.error || "Failed to assign content." }, { status: 400 });
    }

    const activation = await activateAssignedScreens(
      context.orgId,
      context.userId,
      targetIds,
      "client_assign_same"
    );
    if (!activation.ok) {
      return NextResponse.json({ error: activation.error }, { status: 500 });
    }

    await logAuditEvent({
      orgId: context.orgId,
      actorEmail: context.userEmail,
      action: "client_ads_assigned_same",
      entityType: "device",
      metadata: {
        screenCount: targetIds.length,
        mediaIds,
        playlistId: assignment.playlistId,
      },
    });

    return NextResponse.json({
      ok: true,
      mode,
      state: "playing",
      screen_count: targetIds.length,
      item_count: assignment.itemCount ?? 0,
      playlist_id: assignment.playlistId ?? null,
      sync_group_id: assignment.syncGroupId ?? null,
      playlist_started_at: assignment.playlistStartedAt ?? null,
    });
  }

  const filteredAssignments: Record<string, string[]> = {};
  for (const [deviceId, mediaIds] of Object.entries(assignments)) {
    if (validDeviceIds.has(deviceId) && mediaIds.length > 0) {
      filteredAssignments[deviceId] = mediaIds;
    }
  }
  if (Object.keys(filteredAssignments).length === 0) {
    return NextResponse.json(
      { error: "Select at least one ad for a valid screen." },
      { status: 400 }
    );
  }

  const assignment = await applyDifferentContentToScreens(context.orgId, filteredAssignments);
  if (!assignment.ok) {
    return NextResponse.json({ error: assignment.error || "Failed to save assignments." }, { status: 400 });
  }

  const activeIds = Object.keys(filteredAssignments);
  const activation = await activateAssignedScreens(
    context.orgId,
    context.userId,
    activeIds,
    "client_assign_different"
  );
  if (!activation.ok) {
    return NextResponse.json({ error: activation.error }, { status: 500 });
  }

  await logAuditEvent({
    orgId: context.orgId,
    actorEmail: context.userEmail,
    action: "client_ads_assigned_different",
    entityType: "device",
    metadata: {
      screenCount: activeIds.length,
      screens: activeIds,
      assignments: filteredAssignments,
    },
  });

  return NextResponse.json({
    ok: true,
    mode,
    state: "playing",
    screen_count: activeIds.length,
    item_count: Object.values(filteredAssignments).reduce((sum, ids) => sum + ids.length, 0),
    updated: assignment.updated ?? activeIds.length,
  });
}
