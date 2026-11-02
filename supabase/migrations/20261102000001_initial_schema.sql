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
create type org_role as enum ('owner', 'admin', 'editor', 'viewer');
create type device_os as enum ('android', 'windows', 'ios', 'other');
create type device_status as enum ('pending', 'active', 'revoked');
create type orientation_mode as enum ('auto', 'landscape', 'portrait');
create type media_type as enum ('video', 'image', 'website', 'instagram');
create type fit_mode as enum ('contain', 'cover');
create type campaign_status as enum ('draft', 'active', 'paused', 'archived');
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
create type command_status as enum (
  'pending',
  'delivered',
  'acknowledged',
  'succeeded',
  'failed',
  'expired',
  'cancelled'
);
create type kiosk_capability as enum (
  'device_owner',
  'screen_pinning_only',
  'none',
  'unknown'
);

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

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.org_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.org_role not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.org_invites (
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

create table public.device_groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);

create table public.devices (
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
  storage_free_bytes bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.device_credentials (
  device_id uuid primary key references public.devices(id) on delete cascade,
  secret_hash text not null,
  rotated_at timestamptz,
  revoked_at timestamptz,
  recovery_counter_last_used bigint not null default 0
);

create table public.pairing_codes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  attempts int not null default 0
);

create table public.device_pin_policies (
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

create table public.media_categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table public.media_assets (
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

create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.playlist_items (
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

create table public.campaigns (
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

create table public.campaign_assignments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  device_id uuid references public.devices(id) on delete cascade,
  group_id uuid references public.device_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint check_device_or_group_xor check ((device_id is not null) <> (group_id is not null))
);

create table public.device_fallback_playlists (
  device_id uuid primary key references public.devices(id) on delete cascade,
  playlist_id uuid not null references public.playlists(id) on delete restrict,
  updated_at timestamptz not null default now()
);

-- 8. OPERATIONS TABLES

create table public.device_commands (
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

create table public.device_events (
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

create table public.playback_logs (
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

create table public.playback_daily_rollups (
  org_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  device_id uuid not null references public.devices(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete cascade,
  play_count int not null default 0,
  total_duration_ms bigint not null default 0,
  primary key (org_id, day, device_id, campaign_id, media_id)
);

create table public.app_settings (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  heartbeat_seconds int not null default 300,
  offline_threshold_seconds int not null default 750,
  max_upload_bytes bigint not null default 52428800,
  log_retention_days int not null default 30,
  cache_cap_mb int not null default 1024,
  allow_http_urls boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.audit_log (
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

create trigger trg_organizations_updated_at before update on public.organizations
  for each row execute function public.trigger_set_updated_at();

create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.trigger_set_updated_at();

create trigger trg_device_groups_updated_at before update on public.device_groups
  for each row execute function public.trigger_set_updated_at();

create trigger trg_devices_updated_at before update on public.devices
  for each row execute function public.trigger_set_updated_at();

create trigger trg_device_pin_policies_updated_at before update on public.device_pin_policies
  for each row execute function public.trigger_set_updated_at();

create trigger trg_media_assets_updated_at before update on public.media_assets
  for each row execute function public.trigger_set_updated_at();

create trigger trg_playlists_updated_at before update on public.playlists
  for each row execute function public.trigger_set_updated_at();

create trigger trg_campaigns_updated_at before update on public.campaigns
  for each row execute function public.trigger_set_updated_at();

create trigger trg_device_fallback_playlists_updated_at before update on public.device_fallback_playlists
  for each row execute function public.trigger_set_updated_at();

create trigger trg_app_settings_updated_at before update on public.app_settings
  for each row execute function public.trigger_set_updated_at();

-- 10. INDEXES (Section 4 requirements + performance)

create index idx_devices_org_status on public.devices(org_id, status);
create index idx_devices_org_last_seen on public.devices(org_id, last_seen_at);
create index idx_devices_group on public.devices(group_id);
create index idx_media_assets_org_type on public.media_assets(org_id, type) where deleted_at is null;
create index idx_playlist_items_playlist_pos on public.playlist_items(playlist_id, position);
create index idx_campaigns_lookup on public.campaigns(org_id, status, starts_at, ends_at);
create index idx_campaign_assignments_device on public.campaign_assignments(device_id);
create index idx_campaign_assignments_group on public.campaign_assignments(group_id);
create index idx_device_commands_active on public.device_commands(device_id, created_at)
  where status in ('pending', 'delivered');
create index idx_playback_logs_org_started on public.playback_logs(org_id, started_at);
create index idx_playback_logs_device_started on public.playback_logs(device_id, started_at);
create index idx_device_events_device_received on public.device_events(device_id, received_at);
create index idx_audit_log_org_created on public.audit_log(org_id, created_at);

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
create policy org_select on public.organizations
  for select to authenticated
  using (public.is_org_member(id, 'viewer'));

create policy org_update on public.organizations
  for update to authenticated
  using (public.is_org_member(id, 'admin'))
  with check (public.is_org_member(id, 'admin'));

create policy org_delete on public.organizations
  for delete to authenticated
  using (public.is_org_member(id, 'owner'));

-- Org Members
create policy member_select on public.org_members
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy member_insert on public.org_members
  for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

create policy member_update on public.org_members
  for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

create policy member_delete on public.org_members
  for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- Profiles
create policy profile_select on public.profiles
  for select to authenticated
  using (true);

create policy profile_update on public.profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy profile_insert on public.profiles
  for insert to authenticated
  with check (user_id = auth.uid());

-- Org Invites
create policy invite_select on public.org_invites
  for select to authenticated
  using (public.is_org_member(org_id, 'admin'));

create policy invite_insert on public.org_invites
  for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

create policy invite_update on public.org_invites
  for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

create policy invite_delete on public.org_invites
  for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- Device Groups
create policy group_select on public.device_groups
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy group_insert on public.device_groups
  for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

create policy group_update on public.device_groups
  for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

create policy group_delete on public.device_groups
  for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- Devices
create policy device_select on public.devices
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy device_insert on public.devices
  for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

create policy device_update on public.devices
  for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

create policy device_delete on public.devices
  for delete to authenticated
  using (public.is_org_member(org_id, 'admin'));

-- CRITICAL SECURITY RULE: device_credentials, pairing_codes, device_pin_policies
-- NO client-facing policies created. Client requests (anon or authenticated) have zero access.
-- Only accessible via service_role and security definer functions!

-- Media Categories
create policy category_select on public.media_categories
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy category_insert on public.media_categories
  for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

create policy category_update on public.media_categories
  for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

create policy category_delete on public.media_categories
  for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Media Assets
create policy asset_select on public.media_assets
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy asset_insert on public.media_assets
  for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

create policy asset_update on public.media_assets
  for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

create policy asset_delete on public.media_assets
  for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Playlists
create policy playlist_select on public.playlists
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy playlist_insert on public.playlists
  for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

create policy playlist_update on public.playlists
  for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

create policy playlist_delete on public.playlists
  for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Playlist Items
create policy item_select on public.playlist_items
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy item_insert on public.playlist_items
  for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

create policy item_update on public.playlist_items
  for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

create policy item_delete on public.playlist_items
  for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Campaigns
create policy campaign_select on public.campaigns
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy campaign_insert on public.campaigns
  for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

create policy campaign_update on public.campaigns
  for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

create policy campaign_delete on public.campaigns
  for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Campaign Assignments
create policy assignment_select on public.campaign_assignments
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy assignment_insert on public.campaign_assignments
  for insert to authenticated
  with check (public.is_org_member(org_id, 'editor'));

create policy assignment_update on public.campaign_assignments
  for update to authenticated
  using (public.is_org_member(org_id, 'editor'))
  with check (public.is_org_member(org_id, 'editor'));

create policy assignment_delete on public.campaign_assignments
  for delete to authenticated
  using (public.is_org_member(org_id, 'editor'));

-- Device Fallback Playlists
create policy fallback_select on public.device_fallback_playlists
  for select to authenticated
  using (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'viewer')
  ));

create policy fallback_insert on public.device_fallback_playlists
  for insert to authenticated
  with check (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'admin')
  ));

create policy fallback_update on public.device_fallback_playlists
  for update to authenticated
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

create policy fallback_delete on public.device_fallback_playlists
  for delete to authenticated
  using (exists (
    select 1 from public.devices d
    where d.id = device_fallback_playlists.device_id
      and public.is_org_member(d.org_id, 'admin')
  ));

-- Device Commands
create policy command_select on public.device_commands
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy command_insert on public.device_commands
  for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

create policy command_update on public.device_commands
  for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

-- Device Events (Read-only for clients; inserts via service role)
create policy event_select on public.device_events
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

-- Playback Logs (Read-only for clients; inserts via service role)
create policy log_select on public.playback_logs
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

-- Playback Daily Rollups (Read-only for clients)
create policy rollup_select on public.playback_daily_rollups
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

-- App Settings
create policy settings_select on public.app_settings
  for select to authenticated
  using (public.is_org_member(org_id, 'viewer'));

create policy settings_insert on public.app_settings
  for insert to authenticated
  with check (public.is_org_member(org_id, 'admin'));

create policy settings_update on public.app_settings
  for update to authenticated
  using (public.is_org_member(org_id, 'admin'))
  with check (public.is_org_member(org_id, 'admin'));

-- Audit Log (Read-only for org admins/owners; written by server triggers / service role)
create policy audit_select on public.audit_log
  for select to authenticated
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
