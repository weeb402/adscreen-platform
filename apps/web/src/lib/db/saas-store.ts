import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerUserClient } from "@/lib/supabase/server";
import { defaultStorageProvider } from "@/lib/storage/provider";
import { checkScreenCapacity } from "@/lib/db/quotas";
import {
  DEFAULT_MAX_STORAGE_BYTES,
  normalizePlan,
  normalizePlanStatus,
} from "@/lib/billing/plans";
import { CLIENT_STORAGE_QUOTA_BYTES } from "@/lib/media/limits";
import {
  getTickerFromHardwareInfo,
  normalizeTickerColor,
  normalizeTickerSpeed,
} from "@/lib/media/client-ads";
import { resolveDeviceMuted } from "@/lib/device/settings";
import { isEnrolledDeviceStatus } from "@/lib/device/status";
import crypto from "node:crypto";
import {
  ClientOrganization,
  StandeeDevice,
  DeviceOrientation,
  MediaItem,
  AuditEvent,
  ClientStatus,
} from "@/lib/types/saas";

// A screen is considered online while its heartbeat is fresher than 3 minutes.
export const ONLINE_THRESHOLD_MS = 3 * 60 * 1000;

function lastHeartbeatAt(device: {
  last_heartbeat_at?: string | null;
  last_seen_at?: string | null;
}) {
  return device.last_heartbeat_at || device.last_seen_at || null;
}

function tickerFromDeviceRow(device: Record<string, unknown>) {
  const base = getTickerFromHardwareInfo(device.hardware_info);
  return {
    enabled:
      typeof device.ticker_enabled === "boolean" ? device.ticker_enabled : base.enabled,
    text:
      typeof device.ticker_text === "string"
        ? device.ticker_text.slice(0, 300)
        : base.text,
    bg_color: normalizeTickerColor(device.ticker_bg_color, base.bg_color),
    text_color: normalizeTickerColor(device.ticker_text_color, base.text_color),
    speed: normalizeTickerSpeed(device.ticker_speed ?? base.speed),
  };
}

export type QueryIssue = {
  source: string;
  code: string;
  message: string;
  hint?: string | null;
  details?: string | null;
};

type QueryErrorLike = {
  code?: string | null;
  message: string;
  hint?: string | null;
  details?: string | null;
};

export function toQueryIssue(source: string, error: QueryErrorLike): QueryIssue {
  return {
    source,
    code: error.code || "UNKNOWN",
    message: error.message,
    hint: error.hint ?? null,
    details: error.details ?? null,
  };
}

export type ClientPortalUser = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
};

export type ClientOrgRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at?: string | null;
  owner_id?: string | null;
  plan?: string | null;
  plan_status?: string | null;
  plan_expiry_date?: string | null;
  max_screens?: number | null;
  max_storage_bytes?: number | null;
};

export type ClientPortalDataResult =
  | {
      error: "QUERY_FAILED";
      issues: QueryIssue[];
    }
  | {
      clientOrg: ClientOrganization;
      devices: StandeeDevice[];
      mediaItems: MediaItem[];
      issues: QueryIssue[];
    };

function metadataString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function normalizeDeviceOrientation(value?: string | null): DeviceOrientation {
  if (value === "reverse_portrait" || value === "landscape" || value === "portrait") {
    return value;
  }
  return "portrait";
}

/** Private-bucket snapshots are exposed only as short-lived signed URLs. */
async function resolveSnapshotUrl(storagePath?: string | null): Promise<string | null> {
  if (!storagePath) return null;
  try {
    return (
      defaultStorageProvider.getPublicDownloadUrl(storagePath) ??
      (await defaultStorageProvider.getSignedDownloadUrl(storagePath, 60 * 60))
    );
  } catch {
    return null;
  }
}

/**
 * Super Admin: Get real platform-wide metrics
 */
export async function getAdminPlatformMetrics() {
  const admin = createAdminClient();

  const [orgsResult, devicesResult, mediaResult] = await Promise.all([
    admin.from("organizations").select("id, name, slug, created_at").neq("slug", "adscreen-hq"),
    admin.from("devices").select("id, status, paused, kiosk_active, last_seen_at, last_heartbeat_at"),
    admin.from("media_assets").select("id, size_bytes").is("deleted_at", null),
  ]);

  const issues: QueryIssue[] = [];
  if (orgsResult.error) issues.push(toQueryIssue("admin.organizations", orgsResult.error));
  if (devicesResult.error) issues.push(toQueryIssue("admin.devices", devicesResult.error));
  if (mediaResult.error) issues.push(toQueryIssue("admin.media_assets", mediaResult.error));

  const now = Date.now();
  const orgs = orgsResult.data ?? [];
  const devices = devicesResult.data ?? [];
  const media = mediaResult.data ?? [];
  const activeDevices = devices.filter((d) => d.status !== "revoked");
  const totalClients = orgs.length;
  const totalDevices = activeDevices.length;

  let onlineCount = 0;
  let runningAdsCount = 0;

  for (const d of activeDevices) {
    const heartbeat = lastHeartbeatAt(d);
    const lastSeen = heartbeat ? new Date(heartbeat).getTime() : 0;
    const isOnline = now - lastSeen < ONLINE_THRESHOLD_MS && isEnrolledDeviceStatus(d.status);
    if (isOnline) {
      onlineCount++;
      if (d.kiosk_active && !d.paused) {
        runningAdsCount++;
      }
    }
  }

  const offlineCount = totalDevices - onlineCount;
  const totalBytes = media.reduce((acc, m) => acc + (m.size_bytes || 0), 0);
  const totalStorageMb = totalBytes > 0 ? Number((totalBytes / (1024 * 1024)).toFixed(2)) : 0;

  return {
    metrics: {
      totalClients,
      totalDevices,
      onlineCount,
      offlineCount,
      runningAdsCount,
      totalStorageMb,
    },
    issues,
  };
}

/**
 * Super Admin: List all real clients with their usage and limits
 */
export async function getAdminClientsList(): Promise<{
  clients: ClientOrganization[];
  issues: QueryIssue[];
}> {
  const admin = createAdminClient();
  const issues: QueryIssue[] = [];

  const orgsResult = await admin
    .from("organizations")
    .select(
      "id, name, slug, created_at, updated_at, plan, plan_status, plan_expiry_date, max_screens, max_storage_bytes"
    )
    .neq("slug", "adscreen-hq")
    .order("created_at", { ascending: false });

  if (orgsResult.error) issues.push(toQueryIssue("admin.organizations", orgsResult.error));
  const orgs = orgsResult.data ?? [];
  if (orgs.length === 0) return { clients: [], issues };

  // Fetch users to map contact details. Plan/quota values come from the
  // organizations table, which is the authoritative commercial record.
  const usersResult = await admin.auth.admin.listUsers();
  if (usersResult.error) issues.push(toQueryIssue("admin.auth.users", usersResult.error));
  const users = usersResult.data?.users ?? [];

  const membersResult = await admin.from("org_members").select("org_id, user_id");
  if (membersResult.error) issues.push(toQueryIssue("admin.org_members", membersResult.error));

  const devicesResult = await admin
    .from("devices")
    .select("id, org_id, status, paused, kiosk_active, last_seen_at, last_heartbeat_at");
  if (devicesResult.error) issues.push(toQueryIssue("admin.devices", devicesResult.error));

  const mediaResult = await admin
    .from("media_assets")
    .select("id, org_id, size_bytes")
    .is("deleted_at", null);
  if (mediaResult.error) issues.push(toQueryIssue("admin.media_assets", mediaResult.error));

  const orgMembers = membersResult.data ?? [];
  const devices = devicesResult.data ?? [];
  const media = mediaResult.data ?? [];

  const clients: ClientOrganization[] = orgs.map((org) => {
    // Find owner / member user for this org
    const member = orgMembers.find((m) => m.org_id === org.id);
    const user = member ? users.find((u) => u.id === member.user_id) : undefined;
    const meta = user?.user_metadata || {};

    const orgDevices = devices.filter(
      (d) => d.org_id === org.id && d.status !== "revoked"
    );
    const orgMedia = media.filter((m) => m.org_id === org.id);

    const storageBytes = orgMedia.reduce((sum, m) => sum + (m.size_bytes || 0), 0);
    const maxStorageBytes =
      Number(
        org.max_storage_bytes ??
          (meta.storage_limit_mb
            ? Number(meta.storage_limit_mb) * 1024 * 1024
            : DEFAULT_MAX_STORAGE_BYTES)
      ) || DEFAULT_MAX_STORAGE_BYTES;
    const maxScreens = Number(org.max_screens ?? meta.screen_limit ?? 5);
    const plan = normalizePlan(org.plan ?? meta.plan);
    const planStatus = normalizePlanStatus(org.plan_status ?? meta.status);
    const planExpiryDate =
      org.plan_expiry_date ||
      meta.plan_expiry_date ||
      new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
    const status: ClientStatus =
      planStatus === "suspended"
        ? "suspended"
        : new Date(planExpiryDate).getTime() < Date.now()
          ? "expired"
          : "active";

    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      contact_name: meta.contact_name || user?.user_metadata?.full_name || org.name,
      contact_email: user?.email || meta.contact_email || `${org.slug}@client.local`,
      plan,
      plan_status: planStatus,
      screen_limit: maxScreens,
      storage_limit_mb: Math.max(1, Math.round(maxStorageBytes / (1024 * 1024))),
      max_storage_bytes: maxStorageBytes,
      storage_used_bytes: storageBytes,
      status,
      plan_expiry_date: planExpiryDate,
      notes: meta.notes || "",
      created_at: org.created_at,
      updated_at: org.updated_at,
    };
  });

  return { clients, issues };
}

/**
 * Super Admin: List all screens across all clients
 */
export async function getAdminAllScreensList(): Promise<{
  screens: StandeeDevice[];
  issues: QueryIssue[];
}> {
  const admin = createAdminClient();
  const issues: QueryIssue[] = [];

  let devicesResult = await admin
    .from("devices")
    .select(
      "id, org_id, name, os, status, orientation, muted, is_muted, ticker_enabled, ticker_text, ticker_bg_color, ticker_text_color, ticker_speed, hardware_info, app_version, kiosk_active, kiosk_desired, paused, last_seen_at, last_heartbeat_at, activated_at, wifi_connected, wifi_connected_at, has_internet, internet_verified_at, current_item, snapshot_storage_path, snapshot_captured_at, created_at"
    )
    .order("created_at", { ascending: false });
  if (devicesResult.error) {
    devicesResult = (await admin
      .from("devices")
      .select(
        "id, org_id, name, os, status, orientation, is_muted, hardware_info, app_version, kiosk_active, kiosk_desired, paused, last_seen_at, last_heartbeat_at, activated_at, wifi_connected, wifi_connected_at, has_internet, internet_verified_at, current_item, snapshot_storage_path, snapshot_captured_at, created_at"
      )
      .order("created_at", { ascending: false })) as unknown as typeof devicesResult;
  }
  const [orgsResult] = await Promise.all([admin.from("organizations").select("id, name")]);

  if (devicesResult.error) issues.push(toQueryIssue("admin.devices", devicesResult.error));
  if (orgsResult.error) issues.push(toQueryIssue("admin.organizations", orgsResult.error));

  const rawDevices = devicesResult.data ?? [];
  const orgs = orgsResult.data ?? [];
  if (rawDevices.length === 0) return { screens: [], issues };

  const now = Date.now();

  const screens = await Promise.all(rawDevices.map(async (d) => {
    const org = orgs.find((o) => o.id === d.org_id);
    const heartbeat = lastHeartbeatAt(d);
    const lastSeen = heartbeat ? new Date(heartbeat).getTime() : 0;
    const isOnline = now - lastSeen < ONLINE_THRESHOLD_MS && isEnrolledDeviceStatus(d.status);

    let state: "unpaired" | "idle" | "playing" | "paused" | "offline" = "offline";
    if (d.status === "pending") state = "unpaired";
    else if (!isOnline) state = "offline";
    else if (d.paused) state = "paused";
    else if (d.kiosk_active) state = "playing";
    else state = "idle";

    const hw = (d.hardware_info as Record<string, unknown>) || {};
    const resolution = (hw.resolution as string) || "1920x1080 (FHD)";
    const platform = (d.os === "windows" ? "windows" : "android") as "windows" | "android";
    const currentAd = d.current_item ? (typeof d.current_item === "object" ? (d.current_item as any).title : String(d.current_item)) : undefined;

    return {
      id: d.id,
      org_id: d.org_id,
      name: d.name,
      platform,
      resolution,
      status: d.status as any,
      state,
      paused: d.paused,
      kiosk_active: d.kiosk_active,
      kiosk_desired: d.kiosk_desired,
      orientation: normalizeDeviceOrientation(d.orientation),
      muted: resolveDeviceMuted(d as Record<string, unknown>),
      is_muted: resolveDeviceMuted(d as Record<string, unknown>),
      ticker: tickerFromDeviceRow(d as Record<string, unknown>),
      last_seen_at: d.last_seen_at,
      last_heartbeat_at: d.last_heartbeat_at,
      activated_at: d.activated_at,
      wifi_connected: d.wifi_connected,
      wifi_connected_at: d.wifi_connected_at,
      has_internet: d.has_internet,
      internet_verified_at: d.internet_verified_at,
      app_version: d.app_version || "1.0.0",
      ip_address: hw.ip as string | undefined,
      current_ad_title: currentAd,
      snapshot_url: await resolveSnapshotUrl(d.snapshot_storage_path),
      snapshot_captured_at: d.snapshot_captured_at,
      created_at: d.created_at,
      client_name: org?.name || "Direct Client",
    };
  }));

  return { screens, issues };
}

/**
 * Client Portal: Get data strictly scoped to a previously verified org_id.
 *
 * The organization is resolved by the page from supabase.auth.getUser(),
 * org_members, organizations.owner_id and app_metadata.org_id. That keeps this
 * loader free of nested joins: a media/playlist schema issue can never stop the
 * device rows from rendering.
 */
export async function getClientPortalData({
  user,
  org,
}: {
  user: ClientPortalUser;
  org: ClientOrgRow;
}): Promise<ClientPortalDataResult> {
  const admin = createAdminClient();
  const issues: QueryIssue[] = [];
  const orgId = org.id;
  const meta = user.user_metadata || {};

  const maxStorageBytes = Math.min(
    Number(org.max_storage_bytes) || DEFAULT_MAX_STORAGE_BYTES,
    CLIENT_STORAGE_QUOTA_BYTES
  );
  const maxScreens = Number(org.max_screens) || 5;
  const planStatus = normalizePlanStatus(org.plan_status ?? metadataString(meta.status));
  const planExpiryDate =
    org.plan_expiry_date ||
    metadataString(meta.plan_expiry_date) ||
    new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
  const clientStatus: ClientStatus =
    planStatus === "suspended"
      ? "suspended"
      : new Date(planExpiryDate).getTime() < Date.now()
        ? "expired"
        : "active";

  const clientOrg: ClientOrganization = {
    id: org.id,
    name: org.name,
    slug: org.slug,
    contact_name:
      metadataString(meta.contact_name) ||
      metadataString(meta.full_name) ||
      org.name,
    contact_email: user.email || metadataString(meta.contact_email) || "",
    plan: normalizePlan(org.plan ?? metadataString(meta.plan)),
    plan_status: planStatus,
    screen_limit: maxScreens,
    storage_limit_mb: Math.max(1, Math.round(maxStorageBytes / (1024 * 1024))),
    max_storage_bytes: maxStorageBytes,
    storage_used_bytes: 0,
    status: clientStatus,
    plan_expiry_date: planExpiryDate,
    notes: metadataString(meta.notes),
    created_at: org.created_at,
    updated_at: org.updated_at || org.created_at,
  };

  // Fetch screens first, scoped strictly to the verified organization. Using
  // select("*") avoids a hardcoded column list hiding newer schema fields.
  const devicesResult = await admin
    .from("devices")
    .select("*")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  if (devicesResult.error) {
    return {
      error: "QUERY_FAILED",
      issues: [toQueryIssue("devices", devicesResult.error)],
    };
  }

  if (!devicesResult.data) {
    return {
      error: "QUERY_FAILED",
      issues: [
        {
          source: "devices",
          code: "EMPTY_RESPONSE",
          message: "The devices query returned no payload.",
          hint: "Verify the Supabase service-role key and PostgREST availability.",
        },
      ],
    };
  }

  const now = Date.now();
  const devices: StandeeDevice[] = await Promise.all(
    devicesResult.data.map(async (d) => {
      const heartbeat = lastHeartbeatAt(d);
      const lastSeen = heartbeat ? new Date(heartbeat).getTime() : 0;
      const isOnline = now - lastSeen < ONLINE_THRESHOLD_MS && isEnrolledDeviceStatus(d.status);

      const reportedPlaybackState =
        typeof d.playback_state === "string" ? d.playback_state.trim().toLowerCase() : "";
      const allowedPlaybackStates = new Set(["idle", "syncing", "playing", "paused", "error"]);

      let state: "unpaired" | "idle" | "syncing" | "playing" | "paused" | "offline" | "error" = "offline";
      if (d.status === "pending") state = "unpaired";
      else if (!isOnline) state = "offline";
      else if (d.paused) state = "paused";
      else if (allowedPlaybackStates.has(reportedPlaybackState)) {
        state = reportedPlaybackState as "idle" | "syncing" | "playing" | "paused" | "error";
      } else if (d.kiosk_active) state = "playing";
      else state = "idle";

      const hw = (d.hardware_info as Record<string, unknown>) || {};
      const resolution = (hw.resolution as string) || "1920x1080 (FHD)";
      const platform = (d.os === "windows" ? "windows" : "android") as "windows" | "android";
      const currentAd = d.current_item
        ? typeof d.current_item === "object"
          ? (d.current_item as Record<string, unknown>).title
          : String(d.current_item)
        : undefined;

      return {
        id: d.id,
        org_id: d.org_id,
        name: d.name,
        platform,
        resolution,
        status: d.status as any,
        state,
        paused: d.paused,
        kiosk_active: d.kiosk_active,
        kiosk_desired: d.kiosk_desired,
        orientation: normalizeDeviceOrientation(d.orientation),
        muted: resolveDeviceMuted(d as Record<string, unknown>),
        is_muted: resolveDeviceMuted(d as Record<string, unknown>),
        ticker: tickerFromDeviceRow(d as Record<string, unknown>),
        last_seen_at: d.last_seen_at,
        last_heartbeat_at: d.last_heartbeat_at,
        activated_at: d.activated_at,
        wifi_connected: d.wifi_connected,
        wifi_connected_at: d.wifi_connected_at,
        has_internet: d.has_internet,
        internet_verified_at: d.internet_verified_at,
        app_version: d.app_version || "1.0.0",
        ip_address: hw.ip as string | undefined,
        current_ad_title: currentAd as string | undefined,
        snapshot_url: await resolveSnapshotUrl(d.snapshot_storage_path),
        snapshot_captured_at: d.snapshot_captured_at,
        created_at: d.created_at,
        client_name: org.name,
      };
    })
  );

  // Playlists are fetched independently from devices. A missing playlist table
  // or broken join must never hide paired screens.
  const playlistsResult = await admin
    .from("playlists")
    .select("*")
    .eq("org_id", orgId);
  if (playlistsResult.error) {
    issues.push(toQueryIssue("playlists", playlistsResult.error));
  }

  // Media assets are also independent of the device query.
  const mediaResult = await admin
    .from("media_assets")
    .select("*")
    .eq("org_id", orgId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (mediaResult.error) {
    issues.push(toQueryIssue("media_assets", mediaResult.error));
  }

  const mediaItems: MediaItem[] = await Promise.all(
    (mediaResult.data ?? []).map(async (m, idx) => {
      let resolvedUrl = m.url || "";
      if (m.storage_path) {
        try {
          const storage = defaultStorageProvider;
          resolvedUrl =
            storage.getPublicDownloadUrl(m.storage_path) ??
            (await storage.getSignedDownloadUrl(m.storage_path, 7 * 24 * 3600));
        } catch {
          // Keep existing URL fallback if storage signing fails
        }
      }

      return {
        id: m.id,
        org_id: m.org_id,
        type: m.type === "video" ? "video" : "image",
        title: m.title,
        storage_path: m.storage_path,
        url: resolvedUrl,
        width: m.width || undefined,
        height: m.height || undefined,
        size_bytes: m.size_bytes,
        duration_sec: m.duration_ms ? Math.round(m.duration_ms / 1000) : m.type === "video" ? 15 : 10,
        display_order: idx + 1,
        created_at: m.created_at,
      };
    })
  );

  clientOrg.storage_used_bytes = mediaItems.reduce(
    (total, item) => total + Number(item.size_bytes || 0),
    0
  );

  return {
    clientOrg,
    devices,
    mediaItems,
    issues,
  };
}

/**
 * Generate a real 6-character single-use pairing code with 10-minute expiry
 */
export async function generatePairingCodeForClient(orgId: string, deviceName?: string) {
  const admin = createAdminClient();

  // Authoritative DB-backed screen quota check. The database trigger repeats
  // this check at insert time to protect against races.
  const quota = await checkScreenCapacity(orgId, 1);
  if (!quota.ok) {
    return { error: quota.error };
  }

  // Generate 6-character uppercase alphanumeric code with no hyphen: "A1B2C3"
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let rawCode = "";
  for (let i = 0; i < 6; i++) {
    rawCode += chars[crypto.randomInt(0, chars.length)];
  }
  const codeHash = crypto.createHash("sha256").update(rawCode).digest("hex");

  // Pre-create pending device row
  const name = deviceName?.trim() || `Standee Display (${rawCode})`;
  const { data: newDevice, error: devErr } = await admin
    .from("devices")
    .insert({
      org_id: orgId,
      name,
      status: "pending",
      orientation: "portrait",
      kiosk_desired: true,
      hardware_info: { notes: "Awaiting pairing with standee app" },
    })
    .select("id")
    .single();

  if (devErr || !newDevice) {
    return { error: devErr?.message || "Failed to initialize device registration." };
  }

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

  const { error: codeError } = await admin.from("pairing_codes").insert({
    org_id: orgId,
    device_id: newDevice.id,
    code_hash: codeHash,
    expires_at: expiresAt,
    attempts: 0,
  });
  if (codeError) {
    return {
      error: `Device created, but the pairing code could not be stored: ${codeError.message}`,
    };
  }

  return {
    success: true,
    code: rawCode,
    expiresAt,
    deviceId: newDevice.id,
  };
}

/**
 * Log an event to the real audit_log table
 */
export async function logAuditEvent(params: {
  orgId?: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    const admin = createAdminClient();
    const meta = {
      ...(params.metadata || {}),
      ip: params.ipAddress || "system",
      actor_email: params.actorEmail,
    };

    let targetOrgId = params.orgId;
    if (!targetOrgId) {
      const { data: hqOrg } = await admin
        .from("organizations")
        .select("id")
        .eq("slug", "adscreen-hq")
        .maybeSingle();
      targetOrgId = hqOrg?.id;
    }

    // Audit rows are organization-scoped. If no organization exists yet there
    // is nowhere to attach the event, so skip it instead of writing fake data.
    if (!targetOrgId) return;

    await admin.from("audit_log").insert({
      org_id: targetOrgId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId || null,
      metadata: meta,
    });
  } catch (err) {
    console.warn("Audit log notice:", err);
  }
}

/**
 * Super Admin: Get all audit logs
 */
export async function getAdminAuditLogs(limit: number = 200): Promise<{
  logs: AuditEvent[];
  issues: QueryIssue[];
}> {
  const admin = createAdminClient();
  const result = await admin
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  const issues: QueryIssue[] = result.error
    ? [toQueryIssue("admin.audit_log", result.error)]
    : [];

  const logs: AuditEvent[] = (result.data ?? []).map((r) => {
    const rawMeta = (r.metadata as Record<string, unknown>) || {};
    const rawActor = ((rawMeta.actor_email as string) || "").toLowerCase();
    const isAdminActor =
      rawMeta.role === "super_admin" ||
      rawMeta.role === "admin" ||
      r.action.startsWith("admin_") ||
      r.action.startsWith("client_account") ||
      r.action.startsWith("client_password") ||
      r.action.startsWith("client_suspended") ||
      r.action.startsWith("client_reactivated") ||
      r.action.startsWith("client_deleted");

    const sanitizedMeta: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawMeta)) {
      if (k === "actor_email" || k === "clientEmail" || k === "email") continue;
      if (typeof v === "string" && v.includes("@")) continue;
      sanitizedMeta[k] = v;
    }

    const actorLabel = isAdminActor
      ? "Platform Admin"
      : rawActor
      ? "Client Operator"
      : "System";

    return {
      id: r.id,
      org_id: r.org_id,
      actor_email: actorLabel,
      action: r.action,
      entity_type: r.entity_type,
      entity_id: r.entity_id || undefined,
      metadata: sanitizedMeta,
      ip_address: (rawMeta.ip as string) || "N/A",
      created_at: r.created_at,
    };
  });

  return { logs, issues };
}
