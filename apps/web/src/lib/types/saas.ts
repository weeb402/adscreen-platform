export type UserRole = "super_admin" | "admin" | "client";

export type ClientStatus = "active" | "suspended" | "expired";

export type PlanStatus = "active" | "trialing" | "past_due" | "suspended";

export type DeviceState = "unpaired" | "idle" | "syncing" | "playing" | "paused" | "offline" | "error";

export type DeviceOrientation = "portrait" | "reverse_portrait" | "landscape";

export type TickerSettings = {
  enabled: boolean;
  text: string;
  bg_color: string;
  text_color: string;
  speed: "slow" | "normal" | "fast";
};

export interface ClientOrganization {
  id: string;
  name: string;
  slug: string;
  contact_name?: string;
  contact_email?: string;
  plan: "starter" | "standard" | "enterprise" | "custom";
  plan_status?: PlanStatus;
  screen_limit: number;
  storage_limit_mb: number;
  max_storage_bytes?: number;
  storage_used_bytes?: number;
  status: ClientStatus;
  plan_expiry_date: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface StandeeDevice {
  id: string;
  org_id: string;
  name: string;
  platform: "windows" | "android" | "other";
  resolution: string;
  status: "pending" | "active" | "revoked";
  state: DeviceState;
  paused: boolean;
  kiosk_active: boolean;
  kiosk_desired: boolean;
  orientation: DeviceOrientation;
  /** Canonical mute flag: true means the player must be silent. */
  muted: boolean;
  /** Legacy mirror of `muted`, kept for older players. */
  is_muted: boolean;
  ticker?: TickerSettings;
  last_seen_at?: string | null;
  last_heartbeat_at?: string | null;
  /** v1.5.0 connectivity telemetry reported by the Android player. */
  activated_at?: string | null;
  wifi_connected?: boolean | null;
  wifi_connected_at?: string | null;
  has_internet?: boolean | null;
  internet_verified_at?: string | null;
  app_version?: string;
  ip_address?: string;
  current_ad_title?: string;
  snapshot_url?: string | null;
  snapshot_captured_at?: string | null;
  created_at: string;
  client_name?: string;
}

export interface MediaItem {
  id: string;
  org_id: string;
  type: "image" | "video";
  title: string;
  storage_path: string;
  url: string;
  width?: number;
  height?: number;
  size_bytes: number;
  duration_sec: number;
  display_order: number;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  org_id?: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  metadata?: Record<string, unknown>;
  ip_address?: string;
  created_at: string;
}

export interface PairingSession {
  id: string;
  org_id: string;
  /** 6-character uppercase alphanumeric code (no hyphen). */
  code: string;
  expires_at: string;
  used_at?: string | null;
}
