-- ==============================================================================
-- AdScreen Platform: Canonical playback commands & manifest contract
-- Migration: 20261112000001_command_and_manifest_alignment.sql
-- ==============================================================================

-- 1. Canonical playback command values.
-- The portal exposes play/pause/resume/stop, while the original enum only had
-- pause/resume plus kiosk controls. ADD VALUE IF NOT EXISTS is idempotent.
alter type public.command_type add value if not exists 'play';
alter type public.command_type add value if not exists 'stop';

-- 2. Recreate the manifest resolver with the canonical Android contract:
--    duration_ms (int), fit_mode ('contain' | 'cover'), order_index (int),
--    media_id (uuid) and a stable ordering by playlist position.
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
  select * into v_device
  from public.devices
  where id = p_device_id;

  if not found then
    return jsonb_build_object(
      'error', jsonb_build_object('code', 'DEVICE_NOT_FOUND', 'message', 'Device does not exist')
    );
  end if;

  if v_device.status != 'active' then
    return jsonb_build_object(
      'error', jsonb_build_object('code', 'DEVICE_INACTIVE', 'message', 'Device is not active'),
      'status', v_device.status
    );
  end if;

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

  -- Winner: direct device assignment > group assignment; then priority and
  -- most recent start.
  select c.id, c.playlist_id
  into v_campaign_id, v_playlist_id
  from public.campaigns c
  join public.campaign_assignments ca on ca.campaign_id = c.id
  where c.org_id = v_device.org_id
    and c.status = 'active'
    and (ca.device_id = v_device.id or ca.group_id = v_device.group_id)
    and c.starts_at <= now()
    and (c.ends_at is null or c.ends_at >= now())
    and (
      (c.daily_start is null and c.daily_end is null)
      or (
        c.daily_start <= (now() at time zone coalesce(c.timezone, 'UTC'))::time
        and c.daily_end >= (now() at time zone coalesce(c.timezone, 'UTC'))::time
      )
    )
    and (
      c.days_of_week is null
      or extract(dow from (now() at time zone coalesce(c.timezone, 'UTC')))::smallint = any(c.days_of_week)
    )
  order by
    case when ca.device_id = v_device.id then 1 else 2 end asc,
    c.priority desc,
    c.starts_at desc
  limit 1;

  if v_playlist_id is null then
    select fp.playlist_id into v_playlist_id
    from public.device_fallback_playlists fp
    where fp.device_id = v_device.id;
  end if;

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
          'duration_ms', coalesce(
            pi.duration_seconds * 1000,
            ma.duration_ms,
            10000
          ),
          'fit_mode', pi.fit,
          'order_index', pi.position,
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

-- 3. The resolver is SECURITY DEFINER and was previously executable by
--    anon/authenticated through the blanket "grant all on all routines".
--    Only the trusted server (service_role) may call it.
revoke all on function public.resolve_device_manifest(uuid) from public;
revoke all on function public.resolve_device_manifest(uuid) from anon;
revoke all on function public.resolve_device_manifest(uuid) from authenticated;
grant execute on function public.resolve_device_manifest(uuid) to service_role;

-- 4. Enforce device/org consistency for every device-scoped row. Without this,
--    an org admin could attach a command/event to another tenant's device by
--    setting their own org_id.
create or replace function public.enforce_device_org_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.devices d
    where d.id = new.device_id
      and d.org_id = new.org_id
  ) then
    raise exception 'device_id does not belong to org_id'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_device_org_match_commands on public.device_commands;
create trigger enforce_device_org_match_commands
  before insert or update of device_id, org_id on public.device_commands
  for each row execute function public.enforce_device_org_match();

drop trigger if exists enforce_device_org_match_events on public.device_events;
create trigger enforce_device_org_match_events
  before insert or update of device_id, org_id on public.device_events
  for each row execute function public.enforce_device_org_match();

drop trigger if exists enforce_device_org_match_playback_logs on public.playback_logs;
create trigger enforce_device_org_match_playback_logs
  before insert or update of device_id, org_id on public.playback_logs
  for each row execute function public.enforce_device_org_match();

-- 5. Leads: the table is created in a later migration than the blanket schema
--    grant, so grant the minimum privileges explicitly.
grant select, insert on public.leads to anon, authenticated;
grant all on public.leads to service_role;

-- 6. Leads: accept both the proper UTF-8 spelling and the ASCII fallback so
--    forms/clients that strip diacritics do not silently fail the RLS check.
drop policy if exists leads_insert_anon on public.leads;
create policy leads_insert_anon on public.leads
  for insert
  to anon, authenticated
  with check (
    consent = true
    and length(trim(name)) > 0
    and length(trim(email)) > 3
    and business_type in (
      'Retail',
      'Café or restaurant',
      'Cafe or restaurant',
      'Clinic',
      'Salon',
      'Showroom',
      'Events',
      'Other'
    )
  );
