-- ==============================================================================
-- Phase 0 Security Hardening
-- ==============================================================================
-- 1. Replace the blanket schema grants from the initial migration with
--    explicit, role-specific privileges. RLS remains the row-level boundary;
--    these grants are the first boundary that stops anonymous table scans and
--    client access to credential/pairing/OTA tables.
-- 2. Restrict public.profiles reads to the owner or a verified super admin.
-- 3. Guarantee Supabase media storage stays private (signed URLs only).
-- 4. Extend org_id consistency triggers to every relation that carries a
--    tenant id or points at a tenant-scoped parent.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Least-privilege grants
-- ------------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all routines in schema public from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;

-- Anonymous clients may only submit leads and may never read tenant devices.
-- SELECT is granted on public.devices and public.leads because RLS returns zero
-- rows without a matching anon policy; this keeps existing probes deterministic.
grant select on public.devices to anon;
grant select, insert on public.leads to anon;
grant select, insert on public.leads to authenticated;

-- Authenticated clients need DML on the org-scoped application tables covered
-- by RLS policies. Read-only/audit/telemetry tables remain SELECT-only.
grant select, update, delete on public.organizations to authenticated;
grant select, insert, update, delete on public.org_members to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.org_invites to authenticated;
grant select, insert, update, delete on public.device_groups to authenticated;
grant select, insert, update, delete on public.devices to authenticated;
grant select, insert, update, delete on public.media_categories to authenticated;
grant select, insert, update, delete on public.media_assets to authenticated;
grant select, insert, update, delete on public.playlists to authenticated;
grant select, insert, update, delete on public.playlist_items to authenticated;
grant select, insert, update, delete on public.campaigns to authenticated;
grant select, insert, update, delete on public.campaign_assignments to authenticated;
grant select, insert, update, delete on public.device_fallback_playlists to authenticated;
grant select, insert, update on public.device_commands to authenticated;
grant select, insert, update on public.app_settings to authenticated;
grant select on public.device_events to authenticated;
grant select on public.playback_logs to authenticated;
grant select on public.playback_daily_rollups to authenticated;
grant select on public.audit_log to authenticated;

-- Legacy probes against device_credentials must still return 0 rows (no RLS
-- policy exists), but clients receive no write privilege on the table.
grant select on public.device_credentials to authenticated;

-- No grants are intentionally restored to anon/authenticated for:
--   public.pairing_codes, public.device_pin_policies, public.app_releases.

-- Only the security-definer/RPC functions actually used by clients are exposed.
grant execute on function public.is_org_member(uuid, public.org_role) to authenticated;
grant execute on function public.role_priority(public.org_role) to authenticated;
grant execute on function public.create_organization_for_user(text, text) to authenticated;
grant execute on function public.resolve_device_manifest(uuid) to service_role;

-- ------------------------------------------------------------------------------
-- 2. Profiles: own profile only, plus explicit super-admin override
-- ------------------------------------------------------------------------------
-- auth.jwt() exists in Supabase but not in the PGlite test harness, so it is
-- resolved dynamically. The current_setting fallback keeps the function usable
-- in local/test environments and in PostgREST JWT claim forwarding.
create or replace function public.is_super_admin()
returns boolean
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_claims jsonb := '{}'::jsonb;
  v_role text;
begin
  if to_regprocedure('auth.jwt()') is not null then
    begin
      execute 'select auth.jwt()' into v_claims;
    exception when others then
      v_claims := '{}'::jsonb;
    end;
  end if;

  v_role := coalesce(
    nullif(v_claims -> 'app_metadata' ->> 'platform_role', ''),
    nullif(v_claims -> 'app_metadata' ->> 'role', ''),
    nullif(v_claims -> 'user_metadata' ->> 'platform_role', ''),
    nullif(v_claims -> 'user_metadata' ->> 'role', ''),
    nullif(current_setting('request.jwt.claim.platform_role', true), ''),
    ''
  );

  return v_role = 'super_admin';
end;
$$;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

drop policy if exists profile_select on public.profiles;
drop policy if exists profile_select_own on public.profiles;
drop policy if exists profile_select_super_admin on public.profiles;

create policy profile_select_own on public.profiles
  for select to authenticated
  using (user_id = auth.uid());

create policy profile_select_super_admin on public.profiles
  for select to authenticated
  using (public.is_super_admin());

-- ------------------------------------------------------------------------------
-- 3. Media storage: always private, downloads via service-role signed URLs
-- ------------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets
       set public = false
     where name in ('media', 'adscreen-media')
       and public is distinct from false;
  end if;
exception when others then
  -- Storage is an optional Supabase extension; never block core migration.
  null;
end;
$$;

-- ------------------------------------------------------------------------------
-- 4. org_id consistency triggers
-- ------------------------------------------------------------------------------
-- Existing device-scoped trigger already covers device_commands, device_events,
-- and playback_logs. Re-apply it to every table with the same (org_id,
-- device_id) shape and add parent-org checks for content/ops relations.

drop trigger if exists enforce_device_org_match_pairing_codes on public.pairing_codes;
create trigger enforce_device_org_match_pairing_codes
  before insert or update of device_id, org_id on public.pairing_codes
  for each row execute function public.enforce_device_org_match();

create or replace function public.enforce_device_group_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.group_id is not null
    and not exists (
      select 1 from public.device_groups g
      where g.id = new.group_id and g.org_id = new.org_id
    )
  then
    raise exception 'group_id does not belong to org_id' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_device_group_org_match on public.devices;
create trigger enforce_device_group_org_match
  before insert or update of group_id, org_id on public.devices
  for each row execute function public.enforce_device_group_org_match();

create or replace function public.enforce_media_category_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.category_id is not null
    and not exists (
      select 1 from public.media_categories c
      where c.id = new.category_id and c.org_id = new.org_id
    )
  then
    raise exception 'category_id does not belong to org_id' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_media_category_org_match on public.media_assets;
create trigger enforce_media_category_org_match
  before insert or update of category_id, org_id on public.media_assets
  for each row execute function public.enforce_media_category_org_match();

create or replace function public.enforce_playlist_item_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.playlists p
    where p.id = new.playlist_id and p.org_id = new.org_id
  ) or not exists (
    select 1 from public.media_assets m
    where m.id = new.media_id and m.org_id = new.org_id
  ) then
    raise exception 'playlist_id or media_id does not belong to org_id' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_playlist_item_org_match on public.playlist_items;
create trigger enforce_playlist_item_org_match
  before insert or update of playlist_id, media_id, org_id on public.playlist_items
  for each row execute function public.enforce_playlist_item_org_match();

create or replace function public.enforce_campaign_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.playlists p
    where p.id = new.playlist_id and p.org_id = new.org_id
  ) then
    raise exception 'playlist_id does not belong to org_id' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_campaign_org_match on public.campaigns;
create trigger enforce_campaign_org_match
  before insert or update of playlist_id, org_id on public.campaigns
  for each row execute function public.enforce_campaign_org_match();

create or replace function public.enforce_campaign_assignment_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.campaigns c
    where c.id = new.campaign_id and c.org_id = new.org_id
  ) then
    raise exception 'campaign_id does not belong to org_id' using errcode = '42501';
  end if;

  if new.device_id is not null and not exists (
    select 1 from public.devices d
    where d.id = new.device_id and d.org_id = new.org_id
  ) then
    raise exception 'device_id does not belong to org_id' using errcode = '42501';
  end if;

  if new.group_id is not null and not exists (
    select 1 from public.device_groups g
    where g.id = new.group_id and g.org_id = new.org_id
  ) then
    raise exception 'group_id does not belong to org_id' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_campaign_assignment_org_match on public.campaign_assignments;
create trigger enforce_campaign_assignment_org_match
  before insert or update of campaign_id, device_id, group_id, org_id on public.campaign_assignments
  for each row execute function public.enforce_campaign_assignment_org_match();

create or replace function public.enforce_fallback_playlist_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.devices d
    join public.playlists p on p.org_id = d.org_id
    where d.id = new.device_id and p.id = new.playlist_id
  ) then
    raise exception 'fallback playlist does not belong to the device org' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_fallback_playlist_org_match on public.device_fallback_playlists;
create trigger enforce_fallback_playlist_org_match
  before insert or update of device_id, playlist_id on public.device_fallback_playlists
  for each row execute function public.enforce_fallback_playlist_org_match();

create or replace function public.enforce_playback_log_parent_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.media_assets m
    where m.id = new.media_id and m.org_id = new.org_id
  ) then
    raise exception 'media_id does not belong to org_id' using errcode = '42501';
  end if;

  if new.campaign_id is not null and not exists (
    select 1 from public.campaigns c
    where c.id = new.campaign_id and c.org_id = new.org_id
  ) then
    raise exception 'campaign_id does not belong to org_id' using errcode = '42501';
  end if;

  if new.playlist_id is not null and not exists (
    select 1 from public.playlists p
    where p.id = new.playlist_id and p.org_id = new.org_id
  ) then
    raise exception 'playlist_id does not belong to org_id' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_playback_log_parent_org_match on public.playback_logs;
create trigger enforce_playback_log_parent_org_match
  before insert or update of media_id, campaign_id, playlist_id, org_id on public.playback_logs
  for each row execute function public.enforce_playback_log_parent_org_match();

create or replace function public.enforce_rollup_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.devices d where d.id = new.device_id and d.org_id = new.org_id
  ) or not exists (
    select 1 from public.campaigns c where c.id = new.campaign_id and c.org_id = new.org_id
  ) or not exists (
    select 1 from public.media_assets m where m.id = new.media_id and m.org_id = new.org_id
  ) then
    raise exception 'rollup references a parent from a different org' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_rollup_org_match on public.playback_daily_rollups;
create trigger enforce_rollup_org_match
  before insert or update of device_id, campaign_id, media_id, org_id on public.playback_daily_rollups
  for each row execute function public.enforce_rollup_org_match();
