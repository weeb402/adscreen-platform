-- ==============================================================================
-- AdScreen Platform - Phase 1 Migration
-- Schema, Functions, Indexes, Triggers, and Row Level Security (RLS)
-- ==============================================================================

-- 1. EXTENSIONS (Safely load if available in host environment)
do $$
begin
  create extension if not exists "pgcrypto";
exception when others then
  null;
end;
$$;

do $$
begin
  create extension if not exists "uuid-ossp";
exception when others then
  null;
end;
$$;

-- 2. ENUMS
do $$ begin
  create type org_role as enum ('owner', 'admin', 'editor', 'viewer');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type device_os as enum ('android', 'windows', 'ios', 'other');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type device_status as enum ('pending', 'active', 'online', 'revoked');
exception when duplicate_object then null;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_enum e on e.enumtypid = t.oid
    where t.namespace = 'public'::regnamespace
      and t.typname = 'device_status'
      and e.enumlabel = 'online'
  ) then
    alter type public.device_status add value 'online';
  end if;
end $$;
do $$ begin
  create type orientation_mode as enum ('auto', 'landscape', 'portrait');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type media_type as enum ('video', 'image', 'website', 'instagram');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type fit_mode as enum ('contain', 'cover');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type campaign_status as enum ('draft', 'active', 'paused', 'archived');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type command_type as enum (
  'sync_now',
  'pause',
  'resume',
  'restart_player',
  'clear_cache',
  'enter_kiosk',
  'exit_kiosk',
  'update_pin_policy',
  'set_orientation',
  'rotate_secret',
  'reboot'
);
exception when duplicate_object then null;
end $$;
do $$ begin
  create type command_status as enum (
  'pending',
  'delivered',
  'acknowledged',
  'succeeded',
  'failed',
  'expired',
  'cancelled'
);
exception when duplicate_object then null;
end $$;
do $$ begin
  create type kiosk_capability as enum (
  'device_owner',
  'screen_pinning_only',
  'none',
  'unknown'
);
exception when duplicate_object then null;
end $$;

-- 3. HELPER FUNCTIONS

-- Updated_at trigger function
create or replace function public.trigger_set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Role hierarchy priority helper
create or replace function public.role_priority(r public.org_role)
returns int
language sql
immutable
security definer
set search_path = public, pg_temp
as $$
  select case r
    when 'viewer' then 1
    when 'editor' then 2
    when 'admin' then 3
    when 'owner' then 4
    else 0
  end;
$$;

-- RLS Tenancy helper: Checks if calling auth.uid() is an active member with at least min_role
create or replace function public.is_org_member(target_org uuid, min_role public.org_role default 'viewer')
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  user_role public.org_role;
begin
  if auth.uid() is null or target_org is null then
    return false;
  end if;

  select om.role into user_role
  from public.org_members om
  where om.org_id = target_org
    and om.user_id = auth.uid();

  if not found then
    return false;
  end if;

  return public.role_priority(user_role) >= public.role_priority(min_role);
end;
$$;

-- 4. TENANCY & USERS TABLES

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.org_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.org_role not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role public.org_role not null default 'viewer',
  token_hash text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. DEVICE TABLES

create table if not exists public.device_groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  os public.device_os not null default 'android',
  status public.device_status not null default 'pending',
  group_id uuid references public.device_groups(id) on delete set null,
  orientation public.orientation_mode not null default 'auto',
  hardware_info jsonb default '{}'::jsonb,
  app_version text,
  kiosk_capability public.kiosk_capability not null default 'unknown',
  kiosk_desired boolean not null default false,
  kiosk_active boolean not null default false,
  paused boolean not null default false,
  last_seen_at timestamptz,
  last_sync_at timestamptz,
  last_manifest_etag text,
  fcm_token text,
  current_item jsonb,
  playback_state text not null default 'idle',
  storage_free_bytes bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.device_credentials (
  device_id uuid primary key references public.devices(id) on delete cascade,
  secret_hash text not null,
  rotated_at timestamptz,
  revoked_at timestamptz,
  recovery_counter_last_used bigint not null default 0
);

create table if not exists public.pairing_codes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  attempts int not null default 0
);

create table if not exists public.device_pin_policies (
  device_id uuid primary key references public.devices(id) on delete cascade,
  kdf text not null default 'PBKDF2WithHmacSHA256',
  kdf_params jsonb not null default '{"iterations": 210000, "keyLength": 256}'::jsonb,
  salt bytea not null,
  pin_hash bytea not null,
  version int not null default 1,
  max_attempts int not null default 5,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- 6. MEDIA TABLES

create table if not exists public.media_categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  type public.media_type not null,
  title text not null,
  category_id uuid references public.media_categories(id) on delete set null,
  storage_path text,
  mime_type text not null,
  size_bytes bigint not null default 0,
  sha256 text,
  width int,
  height int,
  duration_ms int,
  url text,
  instagram_url text,
  rights_confirmed boolean not null default false,
  rights_confirmed_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 7. CONTENT TABLES

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  position int not null,
  duration_seconds int,
  fit public.fit_mode not null default 'contain',
  transition text not null default 'none',
  created_at timestamptz not null default now(),
  constraint unique_playlist_item_position unique (playlist_id, position) deferrable initially deferred
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  playlist_id uuid not null references public.playlists(id) on delete restrict,
  status public.campaign_status not null default 'draft',
  priority int not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  timezone text not null default 'UTC',
  daily_start time,
  daily_end time,
  days_of_week smallint[],
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campaign_assignments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  device_id uuid references public.devices(id) on delete cascade,
  group_id uuid references public.device_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint check_device_or_group_xor check ((device_id is not null) <> (group_id is not null))
);

create table if not exists public.device_fallback_playlists (
  device_id uuid primary key references public.devices(id) on delete cascade,
  playlist_id uuid not null references public.playlists(id) on delete restrict,
  updated_at timestamptz not null default now()
);

-- 8. OPERATIONS TABLES

create table if not exists public.device_commands (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  type public.command_type not null,
  payload jsonb not null default '{}'::jsonb,
  status public.command_status not null default 'pending',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  acked_at timestamptz,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  attempts int not null default 0,
  result_message text
);

create table if not exists public.device_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  idempotency_key text not null,
  kind text not null,
  payload jsonb default '{}'::jsonb,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint unique_device_event_idempotency unique (device_id, idempotency_key)
);

create table if not exists public.playback_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  playlist_id uuid references public.playlists(id) on delete set null,
  idempotency_key text not null,
  started_at timestamptz not null,
  duration_ms int not null,
  completed boolean not null default true,
  received_at timestamptz not null default now(),
  constraint unique_playback_log_idempotency unique (device_id, idempotency_key)
);

create table if not exists public.playback_daily_rollups (
  org_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  device_id uuid not null references public.devices(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete cascade,
  play_count int not null default 0,
  total_duration_ms bigint not null default 0,
  primary key (org_id, day, device_id, campaign_id, media_id)
);

create table if not exists public.app_settings (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  heartbeat_seconds int not null default 300,
  offline_threshold_seconds int not null default 750,
  max_upload_bytes bigint not null default 52428800,
  log_retention_days int not null default 30,
  cache_cap_mb int not null default 1024,
  allow_http_urls boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 9. TRIGGERS FOR UPDATED_AT

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at before update on public.organizations for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_device_groups_updated_at on public.device_groups;
create trigger trg_device_groups_updated_at before update on public.device_groups for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_devices_updated_at on public.devices;
create trigger trg_devices_updated_at before update on public.devices for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_device_pin_policies_updated_at on public.device_pin_policies;
create trigger trg_device_pin_policies_updated_at before update on public.device_pin_policies for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_media_assets_updated_at on public.media_assets;
create trigger trg_media_assets_updated_at before update on public.media_assets for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_playlists_updated_at on public.playlists;
create trigger trg_playlists_updated_at before update on public.playlists for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_campaigns_updated_at on public.campaigns;
create trigger trg_campaigns_updated_at before update on public.campaigns for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_device_fallback_playlists_updated_at on public.device_fallback_playlists;
create trigger trg_device_fallback_playlists_updated_at before update on public.device_fallback_playlists for each row execute function public.trigger_set_updated_at();

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at before update on public.app_settings for each row execute function public.trigger_set_updated_at();

-- 10. INDEXES (Section 4 requirements + performance)

create index if not exists idx_devices_org_status on public.devices(org_id, status);
create index if not exists idx_devices_org_last_seen on public.devices(org_id, last_seen_at);
create index if not exists idx_devices_group on public.devices(group_id);
create index if not exists idx_media_assets_org_type on public.media_assets(org_id, type) where deleted_at is null;
create index if not exists idx_playlist_items_playlist_pos on public.playlist_items(playlist_id, position);
create index if not exists idx_campaigns_lookup on public.campaigns(org_id, status, starts_at, ends_at);
create index if not exists idx_campaign_assignments_device on public.campaign_assignments(device_id);
create index if not exists idx_campaign_assignments_group on public.campaign_assignments(group_id);
create index if not exists idx_device_commands_active on public.device_commands(device_id, created_at)
  where status in ('pending', 'delivered');
create index if not exists idx_playback_logs_org_started on public.playback_logs(org_id, started_at);
create index if not exists idx_playback_logs_device_started on public.playback_logs(device_id, started_at);
create index if not exists idx_device_events_device_received on public.device_events(device_id, received_at);
create index if not exists idx_audit_log_org_created on public.audit_log(org_id, created_at);

-- 11. ROW LEVEL SECURITY (RLS) POLICIES

-- Enable RLS on every single table
alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.profiles enable row level security;
alter table public.org_invites enable row level security;
alter table public.device_groups enable row level security;
alter table public.devices enable row level security;
alter table public.device_credentials enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.device_pin_policies enable row level security;
alter table public.media_categories enable row level security;
alter table public.media_assets enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_assignments enable row level security;
alter table public.device_fallback_playlists enable row level security;
alter table public.device_commands enable row level security;
alter table public.device_events enable row level security;
alter table public.playback_logs enable row level security;
alter table public.playback_daily_rollups enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_log enable row level security;

-- Organizations
drop policy if exists org_select on public.organizations;
create policy org_select on public.organizations for select to authenticated
  using (public.is_org_member(id, 'viewer'));

drop policy if exists org_update on public.organizations;
create policy org_update on public.organizations for update to authenticated
  using (public.is_org_member(id, 'admin'))
  with check (public.is_org_member(id, 'admin'));

drop policy if exists org_delete on public.organizations;
create policy org_delete on public.organizations for delete to authenticated
  using (public.is_org_member(id, 'owner'));

-- Org Members
drop policy if exists member_select on public.org_members;
create policy member_select on public.org_members for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists member_insert on public.org_members;
create policy member_insert on public.org_members for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists member_update on public.org_members;
create policy member_update on public.org_members for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists member_delete on public.org_members;
create policy member_delete on public.org_members for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- Profiles
drop policy if exists profile_select on public.profiles;
create policy profile_select on public.profiles for select to authenticated
  using (true);

drop policy if exists profile_update on public.profiles;
create policy profile_update on public.profiles for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists profile_insert on public.profiles;
create policy profile_insert on public.profiles for insert to authenticated
  with check (user_id = auth.uid());

-- Org Invites
drop policy if exists invite_select on public.org_invites;
create policy invite_select on public.org_invites for select to authenticated
  using (public.is_org_member(org_id, 'admin'));

drop policy if exists invite_insert on public.org_invites;
create policy invite_insert on public.org_invites for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists invite_update on public.org_invites;
create policy invite_update on public.org_invites for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists invite_delete on public.org_invites;
create policy invite_delete on public.org_invites for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- Device Groups
drop policy if exists group_select on public.device_groups;
create policy group_select on public.device_groups for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists group_insert on public.device_groups;
create policy group_insert on public.device_groups for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists group_update on public.device_groups;
create policy group_update on public.device_groups for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists group_delete on public.device_groups;
create policy group_delete on public.device_groups for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- Devices
drop policy if exists device_select on public.devices;
create policy device_select on public.devices for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists device_insert on public.devices;
create policy device_insert on public.devices for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists device_update on public.devices;
create policy device_update on public.devices for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists device_delete on public.devices;
create policy device_delete on public.devices for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- CRITICAL SECURITY RULE: device_credentials, pairing_codes, device_pin_policies
-- NO client-facing policies created. Client requests (anon or authenticated) have zero access.
-- Only accessible via service_role and security definer functions!

-- Media Categories
drop policy if exists category_select on public.media_categories;
create policy category_select on public.media_categories for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists category_insert on public.media_categories;
create policy category_insert on public.media_categories for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists category_update on public.media_categories;
create policy category_update on public.media_categories for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists category_delete on public.media_categories;
create policy category_delete on public.media_categories for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Media Assets
drop policy if exists asset_select on public.media_assets;
create policy asset_select on public.media_assets for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists asset_insert on public.media_assets;
create policy asset_insert on public.media_assets for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists asset_update on public.media_assets;
create policy asset_update on public.media_assets for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists asset_delete on public.media_assets;
create policy asset_delete on public.media_assets for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Playlists
drop policy if exists playlist_select on public.playlists;
create policy playlist_select on public.playlists for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists playlist_insert on public.playlists;
create policy playlist_insert on public.playlists for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists playlist_update on public.playlists;
create policy playlist_update on public.playlists for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists playlist_delete on public.playlists;
create policy playlist_delete on public.playlists for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Playlist Items
drop policy if exists item_select on public.playlist_items;
create policy item_select on public.playlist_items for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists item_insert on public.playlist_items;
create policy item_insert on public.playlist_items for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists item_update on public.playlist_items;
create policy item_update on public.playlist_items for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists item_delete on public.playlist_items;
create policy item_delete on public.playlist_items for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Campaigns
drop policy if exists campaign_select on public.campaigns;
create policy campaign_select on public.campaigns for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists campaign_insert on public.campaigns;
create policy campaign_insert on public.campaigns for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists campaign_update on public.campaigns;
create policy campaign_update on public.campaigns for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists campaign_delete on public.campaigns;
create policy campaign_delete on public.campaigns for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Campaign Assignments
drop policy if exists assignment_select on public.campaign_assignments;
create policy assignment_select on public.campaign_assignments for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists assignment_insert on public.campaign_assignments;
create policy assignment_insert on public.campaign_assignments for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists assignment_update on public.campaign_assignments;
create policy assignment_update on public.campaign_assignments for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

drop policy if exists assignment_delete on public.campaign_assignments;
create policy assignment_delete on public.campaign_assignments for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Device Fallback Playlists
drop policy if exists fallback_select on public.device_fallback_playlists;
create policy fallback_select on public.device_fallback_playlists for select to authenticated
  using (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'viewer')
  ));

drop policy if exists fallback_insert on public.device_fallback_playlists;
create policy fallback_insert on public.device_fallback_playlists for insert to authenticated
  with check (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'admin')
  ));

drop policy if exists fallback_update on public.device_fallback_playlists;
create policy fallback_update on public.device_fallback_playlists for update to authenticated
  using (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'admin')
  ))
  with check (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'admin')
  ));

drop policy if exists fallback_delete on public.device_fallback_playlists;
create policy fallback_delete on public.device_fallback_playlists for delete to authenticated
  using (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'admin')
  ));

-- Device Commands
drop policy if exists command_select on public.device_commands;
create policy command_select on public.device_commands for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists command_insert on public.device_commands;
create policy command_insert on public.device_commands for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists command_update on public.device_commands;
create policy command_update on public.device_commands for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

-- Device Events (Read-only for clients; inserts via service role)
drop policy if exists event_select on public.device_events;
create policy event_select on public.device_events for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

-- Playback Logs (Read-only for clients; inserts via service role)
drop policy if exists log_select on public.playback_logs;
create policy log_select on public.playback_logs for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

-- Playback Daily Rollups (Read-only for clients)
drop policy if exists rollup_select on public.playback_daily_rollups;
create policy rollup_select on public.playback_daily_rollups for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

-- App Settings
drop policy if exists settings_select on public.app_settings;
create policy settings_select on public.app_settings for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

drop policy if exists settings_insert on public.app_settings;
create policy settings_insert on public.app_settings for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

drop policy if exists settings_update on public.app_settings;
create policy settings_update on public.app_settings for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

-- Audit Log (Read-only for org admins/owners; written by server triggers / service role)
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- 12. INITIAL USER SIGNUP RPC
-- On user signup, securely create their organization and assign them the 'owner' role.
create or replace function public.create_organization_for_user(
  org_name text,
  org_slug text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_org_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Unauthorized: Must be logged in';
  end if;

  insert into public.organizations (name, slug)
  values (org_name, org_slug)
  returning id into new_org_id;

  insert into public.org_members (org_id, user_id, role)
  values (new_org_id, auth.uid(), 'owner');

  insert into public.app_settings (org_id)
  values (new_org_id);

  insert into public.audit_log (org_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (new_org_id, auth.uid(), 'create_organization', 'organizations', new_org_id, jsonb_build_object('name', org_name, 'slug', org_slug));

  return new_org_id;
end;
$$;

-- 13. SCHEMA GRANTS
-- Grant schema and table access to Supabase client roles so RLS policies govern row-level access.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;


-- ==============================================================================
-- AdScreen Platform - Phase 1 Migration
-- Manifest Resolver Function & Storage Bucket Configuration
-- ==============================================================================

-- 1. MANIFEST RESOLVER POSTGRESQL FUNCTION
-- Single source of truth for device playback manifests.

create or replace function public.resolve_device_manifest(p_device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_device public.devices%rowtype;
  v_campaign_id uuid;
  v_playlist_id uuid;
  v_manifest_items jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  -- Fetch target device
  select * into v_device
  from public.devices
  where id = p_device_id;

  if not found then
    return jsonb_build_object(
      'error', jsonb_build_object('code', 'DEVICE_NOT_FOUND', 'message', 'Device does not exist')
    );
  end if;

  if v_device.status::text not in ('active', 'online') then
    return jsonb_build_object(
      'error', jsonb_build_object('code', 'DEVICE_INACTIVE', 'message', 'Device is not active'),
      'status', v_device.status
    );
  end if;

  -- If device is paused, return immediate paused manifest
  if v_device.paused then
    return jsonb_build_object(
      'device_id', v_device.id,
      'org_id', v_device.org_id,
      'paused', true,
      'orientation', v_device.orientation,
      'kiosk_desired', v_device.kiosk_desired,
      'items', '[]'::jsonb
    );
  end if;

  -- Find the winning active campaign based on conflict precedence:
  -- 1. Direct device assignment beats group assignment (assignment_rank = 1 vs 2)
  -- 2. Higher campaign priority (priority desc)
  -- 3. Most recently started (starts_at desc)
  select c.id, c.playlist_id
  into v_campaign_id, v_playlist_id
  from public.campaigns c
  join public.campaign_assignments ca on ca.campaign_id = c.id
  where c.org_id = v_device.org_id
    and c.status = 'active'
    and (ca.device_id = v_device.id or ca.group_id = v_device.group_id)
    -- Schedule window check
    and c.starts_at <= now()
    and (c.ends_at is null or c.ends_at >= now())
    -- Timezone-aware daily window check (if specified)
    and (
      (c.daily_start is null and c.daily_end is null)
      or (
        c.daily_start <= (now() at time zone coalesce(c.timezone, 'UTC'))::time
        and c.daily_end >= (now() at time zone coalesce(c.timezone, 'UTC'))::time
      )
    )
    -- Day of week check (if specified, 0 = Sunday, 6 = Saturday)
    and (
      c.days_of_week is null
      or extract(dow from (now() at time zone coalesce(c.timezone, 'UTC')))::smallint = any(c.days_of_week)
    )
  order by
    case when ca.device_id = v_device.id then 1 else 2 end asc,
    c.priority desc,
    c.starts_at desc
  limit 1;

  -- If no campaign is active, check fallback playlist
  if v_playlist_id is null then
    select fp.playlist_id into v_playlist_id
    from public.device_fallback_playlists fp
    where fp.device_id = v_device.id;
  end if;

  -- If a playlist was resolved, fetch active items with media assets
  if v_playlist_id is not null then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', pi.id,
          'media_id', ma.id,
          'type', ma.type,
          'title', ma.title,
          'storage_path', ma.storage_path,
          'mime_type', ma.mime_type,
          'size_bytes', ma.size_bytes,
          'sha256', ma.sha256,
          'duration_seconds', coalesce(pi.duration_seconds, case when ma.duration_ms is not null then ceil(ma.duration_ms / 1000.0)::int else 10 end),
          'fit', pi.fit,
          'transition', pi.transition,
          'url', ma.url,
          'instagram_url', ma.instagram_url
        ) order by pi.position asc
      ),
      '[]'::jsonb
    ) into v_manifest_items
    from public.playlist_items pi
    join public.media_assets ma on ma.id = pi.media_id
    where pi.playlist_id = v_playlist_id
      and ma.deleted_at is null;
  end if;

  v_result := jsonb_build_object(
    'device_id', v_device.id,
    'org_id', v_device.org_id,
    'campaign_id', v_campaign_id,
    'playlist_id', v_playlist_id,
    'paused', false,
    'orientation', v_device.orientation,
    'kiosk_desired', v_device.kiosk_desired,
    'items', v_manifest_items
  );

  return v_result;
end;
$$;

-- 2. STORAGE BUCKET CONFIGURATION
-- Setup private 'media' bucket in storage.buckets if storage extension schema exists
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'media',
      'media',
      false,
      52428800, -- 50MB max upload
      array[
        'video/mp4',
        'video/webm',
        'image/jpeg',
        'image/png',
        'image/webp'
      ]
    )
    on conflict (id) do update set
      public = false,
      file_size_limit = 52428800;
  end if;
exception when others then
  -- Storage bucket will be created via Supabase dashboard if direct insert is restricted
  null;
end;
$$;

-- NOTE: In Supabase Cloud, storage.objects is owned by supabase_storage_admin.
-- Direct "create policy on storage.objects" from the SQL Editor will trigger ERROR 42501 (must be owner of table objects).
-- File access is authenticated via server-side signed URLs (generateSignedUploadUrl / getSignedDownloadUrl).

-- 3. MARKETING LEADS CAPTURE TABLE (Landing Page)
create table if not exists public.leads (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email text not null,
    phone text null,
    business_type text not null,
    message text null,
    consent boolean not null check (consent = true),
    source text not null default 'landing_page',
    created_at timestamptz not null default now(),
    ip_hash text null
);

create index if not exists idx_leads_created_at on public.leads(created_at desc);
create index if not exists idx_leads_email on public.leads(email);
create index if not exists idx_leads_ip_hash on public.leads(ip_hash);

alter table public.leads enable row level security;

-- Anonymous users can ONLY insert leads with positive consent
drop policy if exists leads_insert_anon on public.leads;
create policy leads_insert_anon on public.leads
    for insert
    to anon, authenticated
    with check (
        consent = true
        and length(trim(name)) > 0
        and length(trim(email)) > 3
        and business_type in ('Retail', 'Café or restaurant', 'Clinic', 'Salon', 'Showroom', 'Events', 'Other')
    );

-- Only service_role can select/read all leads
drop policy if exists leads_service_role_all on public.leads;
create policy leads_service_role_all on public.leads
    for all
    to service_role
    using (true)
    with check (true);
-- ==============================================================================
-- v1.6.1: live playback state and enrollment-aware analytics
-- ==============================================================================
-- Heartbeats now report `live_state` (playing/idle), which the API maps to
-- devices.playback_state. Session history records the transition that opened or
-- refreshed a session. Both aggregate RPCs explicitly accept active AND online
-- devices so a live screen is never excluded from VERIFIED PLAYS / UPTIME.
-- ==============================================================================
alter table public.device_sessions
  add column if not exists event_type text not null default 'heartbeat';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'device_sessions_event_type_check'
       and conrelid = 'public.device_sessions'::regclass
  ) then
    alter table public.device_sessions
      add constraint device_sessions_event_type_check
      check (event_type in (
        'heartbeat', 'boot', 'app_start',
        'wifi_connected', 'wifi_lost',
        'internet_verified', 'internet_lost'
      ));
  end if;
end;
$$;

create index if not exists device_sessions_event_type_idx
  on public.device_sessions (device_id, event_type, started_at desc);

comment on column public.device_sessions.event_type is
  'Connection transition that created or refreshed the online session.';
comment on column public.devices.playback_state is
  'Real device playback state reported in heartbeat: idle, syncing, playing, error. v1.6.1 maps live_state playing/idle here.';

-- ------------------------------------------------------------------------------
-- Proof-of-play: only enrolled devices and media owned by the same org count.
-- The status list intentionally includes both `active` and `online`.
-- ------------------------------------------------------------------------------
create or replace function public.proof_of_play_aggregate(
  p_from timestamptz,
  p_org uuid default null,
  p_device uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with filtered as (
    select distinct on (d.device_id, d.dedupe_key)
           d.device_id,
           d.org_id,
           d.media_id,
           coalesce(d.media_title, 'Ad') as media_title,
           coalesce(d.media_type, 'image') as media_type,
           d.started_at,
           coalesce(d.duration_ms, 0)::bigint as duration_ms,
           coalesce(d.actual_play_ms, 0)::bigint as actual_play_ms
      from (
        select p.*, coalesce(p.event_id, p.id::text) as dedupe_key
          from public.playback_logs p
          join public.devices dev
            on dev.id = p.device_id
           and dev.org_id = p.org_id
           and dev.status::text in ('active', 'online')
          join public.media_assets ma
            on ma.id = p.media_id
           and ma.org_id = p.org_id
         where p.started_at >= p_from
           and (p_org is null or p.org_id = p_org)
           and (p_device is null or p.device_id = p_device)
      ) d
     order by d.device_id, d.dedupe_key, d.started_at desc
  ),
  per_media as (
    select media_id,
           max(media_title) as media_title,
           max(media_type) as media_type,
           count(*)::bigint as play_count,
           coalesce(sum(duration_ms), 0)::bigint as total_duration_ms,
           coalesce(sum(actual_play_ms), 0)::bigint as total_play_ms
      from filtered
     group by media_id
  ),
  per_device as (
    select device_id,
           count(*)::bigint as play_count,
           coalesce(sum(actual_play_ms), 0)::bigint as total_play_ms,
           max(started_at) as last_played_at
      from filtered
     group by device_id
  )
  select jsonb_build_object(
    'verified_plays', (select coalesce(sum(play_count), 0) from per_media),
    'scheduled_runtime_ms', (select coalesce(sum(total_duration_ms), 0) from per_media),
    'exact_runtime_ms', (select coalesce(sum(total_play_ms), 0) from per_media),
    'per_ad', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'media_id', media_id,
               'media_title', media_title,
               'media_type', media_type,
               'play_count', play_count,
               'total_duration_ms', total_duration_ms,
               'total_play_ms', total_play_ms
             ) order by play_count desc, total_play_ms desc), '[]'::jsonb)
        from per_media
    ),
    'per_device', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'device_id', device_id,
               'play_count', play_count,
               'total_play_ms', total_play_ms,
               'last_played_at', last_played_at
             ) order by total_play_ms desc), '[]'::jsonb)
        from per_device
    )
  );
$$;

-- ------------------------------------------------------------------------------
-- Session uptime: the enrollment join accepts active and online devices.
-- ------------------------------------------------------------------------------
create or replace function public.device_session_summary(
  p_from timestamptz,
  p_to timestamptz default now(),
  p_org uuid default null,
  p_device uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with scoped as (
    select s.*
      from public.device_sessions s
      join public.devices d
        on d.id = s.device_id
       and d.org_id = s.org_id
       and d.status::text in ('active', 'online')
     where (p_org is null or s.org_id = p_org)
       and (p_device is null or s.device_id = p_device)
       and s.started_at < p_to
  ),
  uptime as (
    select device_id,
           coalesce(sum(
             extract(epoch from (
               least(coalesce(ended_at, p_to), p_to) - greatest(started_at, p_from)
             )) * 1000
           )::bigint, 0)::bigint as uptime_ms
      from scoped
     where coalesce(ended_at, p_to) > p_from
     group by device_id
  ),
  latest as (
    select distinct on (device_id)
           device_id, started_at, last_ping_at, ended_at, status, duration_seconds
      from scoped
     order by device_id, started_at desc
  ),
  device_ids as (
    select device_id from latest
    union
    select device_id from uptime
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'device_id', ids.device_id,
           'status', coalesce(l.status, 'offline'),
           'on_since', case when coalesce(l.status, 'offline') = 'online' then l.started_at end,
           'off_since', case when coalesce(l.status, 'offline') = 'offline' then l.ended_at end,
           'last_ping_at', l.last_ping_at,
           'uptime_ms', coalesce(u.uptime_ms, 0),
           'sessions', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'started_at', h.started_at,
                      'ended_at', h.ended_at,
                      'status', h.status,
                      'event_type', h.event_type,
                      'duration_seconds', h.duration_seconds
                    ) order by h.started_at desc)
               from (
                 select h2.started_at, h2.ended_at, h2.status,
                        h2.event_type, h2.duration_seconds
                   from scoped h2
                  where h2.device_id = ids.device_id
                  order by h2.started_at desc
                  limit 20
               ) h
           ), '[]'::jsonb)
         )), '[]'::jsonb)
    from device_ids ids
    left join latest l on l.device_id = ids.device_id
    left join uptime u on u.device_id = ids.device_id;
$$;

revoke all on function public.proof_of_play_aggregate(timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.proof_of_play_aggregate(timestamptz, uuid, uuid) to service_role;
revoke all on function public.device_session_summary(timestamptz, timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.device_session_summary(timestamptz, timestamptz, uuid, uuid) to service_role;

