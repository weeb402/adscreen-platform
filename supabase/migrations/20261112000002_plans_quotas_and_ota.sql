-- ==============================================================================
-- AdScreen Platform: Commercial plans, hard quotas, offline alerts & OTA
-- Migration: 20261112000002_plans_quotas_and_ota.sql
-- ==============================================================================

-- 1. Organization plan and quota fields. These are the authoritative limits;
--    user metadata is kept for backwards compatibility only.
alter table public.organizations
  add column if not exists plan text not null default 'standard',
  add column if not exists plan_status text not null default 'active'
    check (plan_status in ('active', 'trialing', 'past_due', 'suspended')),
  add column if not exists plan_expiry_date timestamptz,
  add column if not exists max_screens int not null default 5
    check (max_screens >= 0),
  add column if not exists max_storage_bytes bigint not null default 5368709120
    check (max_storage_bytes >= 0);

-- Backfill existing organizations from the owner's user metadata where the
-- Supabase auth schema exposes raw_user_meta_data. The guard keeps this
-- migration portable for local/Postgres test environments.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'auth'
      and table_name = 'users'
      and column_name = 'raw_user_meta_data'
  ) then
    execute $migration$
      update public.organizations o
      set
        plan = coalesce(
          nullif(u.raw_user_meta_data->>'plan', ''),
          o.plan
        ),
        plan_status = case
          when u.raw_user_meta_data->>'status' in ('active', 'trialing', 'past_due', 'suspended')
            then u.raw_user_meta_data->>'status'
          when u.raw_user_meta_data->>'status' = 'expired'
            then 'suspended'
          else o.plan_status
        end,
        max_screens = greatest(
          0,
          coalesce((u.raw_user_meta_data->>'screen_limit')::int, o.max_screens)
        ),
        max_storage_bytes = greatest(
          0,
          coalesce(
            (u.raw_user_meta_data->>'storage_limit_mb')::bigint * 1048576,
            o.max_storage_bytes
          )
        ),
        plan_expiry_date = coalesce(
          nullif(u.raw_user_meta_data->>'plan_expiry_date', '')::timestamptz,
          o.plan_expiry_date
        )
      from public.org_members m
      join auth.users u on u.id = m.user_id
      where m.org_id = o.id
        and m.role = 'owner';
    $migration$;
  end if;
end;
$$;

-- RLS is row-level only. Prevent a client admin from calling Supabase directly
-- and upgrading their own screens/storage. Only the service role (admin portal,
-- billing webhook, trusted server code) may change commercial fields.
create or replace function public.protect_organization_plan_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') = 'service_role'
    or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
  then
    return new;
  end if;

  if new.plan is distinct from old.plan
    or new.plan_status is distinct from old.plan_status
    or new.plan_expiry_date is distinct from old.plan_expiry_date
    or new.max_screens is distinct from old.max_screens
    or new.max_storage_bytes is distinct from old.max_storage_bytes
  then
    raise exception 'Only platform administrators may change plan or quota fields'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_organization_plan_fields on public.organizations;
create trigger protect_organization_plan_fields
  before update on public.organizations
  for each row execute function public.protect_organization_plan_fields();

-- 2. Heartbeat/offline-alert columns. `last_seen_at` remains the canonical
--    telemetry field for backwards compatibility; the trigger keeps the new
--    heartbeat field in lockstep for dashboards and alerting.
alter table public.devices
  add column if not exists last_heartbeat_at timestamptz,
  add column if not exists offline_alert_sent_at timestamptz;

update public.devices
set last_heartbeat_at = last_seen_at
where last_heartbeat_at is null
  and last_seen_at is not null;

create or replace function public.sync_device_heartbeat_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.last_seen_at is not null
    and (
      tg_op = 'INSERT'
      or new.last_seen_at is distinct from old.last_seen_at
    )
  then
    new.last_heartbeat_at := new.last_seen_at;
  elsif new.last_heartbeat_at is not null
    and (
      tg_op = 'INSERT'
      or new.last_heartbeat_at is distinct from old.last_heartbeat_at
    )
  then
    new.last_seen_at := new.last_heartbeat_at;
  end if;

  return new;
end;
$$;

drop trigger if exists sync_device_heartbeat_columns on public.devices;
create trigger sync_device_heartbeat_columns
  before insert or update of last_seen_at, last_heartbeat_at on public.devices
  for each row execute function public.sync_device_heartbeat_columns();

create index if not exists idx_devices_heartbeat_offline
  on public.devices(last_heartbeat_at)
  where status = 'active' and offline_alert_sent_at is null;

-- 3. Hard screen quota. Enforced for inserts and for reactivating a revoked
--    device, so no client can bypass the app-side checks.
create or replace function public.enforce_org_screen_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit int;
  v_used int;
begin
  if new.status = 'revoked' then
    return new;
  end if;

  if tg_op = 'UPDATE'
    and old.status <> 'revoked'
    and old.org_id = new.org_id
  then
    return new;
  end if;

  select max_screens into v_limit
  from public.organizations
  where id = new.org_id;

  if v_limit is null then
    return new;
  end if;

  select count(*) into v_used
  from public.devices
  where org_id = new.org_id
    and status <> 'revoked'
    and id <> new.id;

  if v_used >= v_limit then
    raise exception 'Screen quota exceeded (% / %). Upgrade the plan to add more screens.',
      v_used, v_limit
      using errcode = 'P0001',
            hint = 'PLAN_SCREEN_LIMIT';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_org_screen_quota on public.devices;
create trigger enforce_org_screen_quota
  before insert or update of status, org_id on public.devices
  for each row execute function public.enforce_org_screen_quota();

-- 4. Hard storage quota. Enforced when media metadata is finalized so a client
--    cannot exceed their plan by bypassing the upload UI.
create or replace function public.enforce_org_storage_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit bigint;
  v_used bigint;
begin
  if new.size_bytes is null or new.size_bytes <= 0 or new.deleted_at is not null then
    return new;
  end if;

  select max_storage_bytes into v_limit
  from public.organizations
  where id = new.org_id;

  if v_limit is null then
    return new;
  end if;

  select coalesce(sum(size_bytes), 0) into v_used
  from public.media_assets
  where org_id = new.org_id
    and deleted_at is null
    and id <> new.id;

  if v_used + new.size_bytes > v_limit then
    raise exception 'Storage quota exceeded (% MB / % MB). Upgrade the plan or remove media.',
      round((v_used + new.size_bytes) / 1048576.0, 2),
      round(v_limit / 1048576.0, 2)
      using errcode = 'P0001',
            hint = 'PLAN_STORAGE_LIMIT';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_org_storage_quota on public.media_assets;
create trigger enforce_org_storage_quota
  before insert or update of size_bytes, deleted_at, org_id on public.media_assets
  for each row execute function public.enforce_org_storage_quota();

-- 5. OTA release catalogue. Only the service role (device update-check route)
--    may read or manage releases; no client RLS policies are intentionally
--    created.
create table if not exists public.app_releases (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'android'
    check (platform in ('android', 'windows')),
  version_code int not null check (version_code > 0),
  version_name text not null,
  download_url text not null,
  sha256_checksum text,
  mandatory boolean not null default false,
  created_at timestamptz not null default now(),
  unique (platform, version_code)
);

alter table public.app_releases enable row level security;

create index if not exists idx_app_releases_latest
  on public.app_releases(platform, version_code desc);

grant all on public.app_releases to service_role;
revoke all on public.app_releases from anon, authenticated;
