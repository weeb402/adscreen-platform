-- ==============================================================================
-- AdScreen Platform v1.3.3
--   1. Manifest resolver agrees with the client portal for synced groups.
--   2. Proof-of-Play impressions: exact runtime columns + event_id dedupe.
-- Idempotent: safe to re-run on any environment.
-- ==============================================================================

-- 1. Resolver: when the portal has published a SYNCED GROUP, the
--    device_fallback_playlists row is the canonical source of truth. Prefer it
--    over campaign targeting so /client "Synced Group • N ads" and the device
--    manifest always resolve to the same N items. Custom screens keep the old
--    campaign-first priority.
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

  -- v1.3.3: portal-published synced groups must win over campaign targeting.
  if nullif(trim(coalesce(v_device.hardware_info ->> 'sync_group_id', '')), '') is not null then
    select fp.playlist_id into v_playlist_id
    from public.device_fallback_playlists fp
    where fp.device_id = v_device.id;
  end if;

  if v_playlist_id is null then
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
  end if;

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
          'duration_ms', coalesce(pi.duration_seconds * 1000, ma.duration_ms, 10000),
          'fit_mode', pi.fit,
          'order_index', pi.position,
          'transition', pi.transition,
          'url', ma.url,
          'instagram_url', ma.instagram_url,
          'state', 'playing'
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
    'state', 'playing',
    'items', v_manifest_items
  );

  return v_result;
end;
$$;

revoke all on function public.resolve_device_manifest(uuid) from public;
revoke all on function public.resolve_device_manifest(uuid) from anon;
revoke all on function public.resolve_device_manifest(uuid) from authenticated;
grant execute on function public.resolve_device_manifest(uuid) to service_role;

-- 2. Proof-of-Play exact runtime + idempotent event storage.
alter table public.playback_logs
  add column if not exists event_id text,
  add column if not exists ended_at timestamptz,
  add column if not exists media_title text,
  add column if not exists media_type text,
  add column if not exists actual_play_ms bigint not null default 0,
  add column if not exists device_online_during_play boolean not null default false,
  add column if not exists total_screen_runtime_ms bigint not null default 0,
  add column if not exists play_count integer not null default 1;

create unique index if not exists playback_logs_device_event_id_key
  on public.playback_logs (device_id, event_id)
  where event_id is not null;

create index if not exists playback_logs_org_received_idx
  on public.playback_logs (org_id, received_at desc);

-- 3. Graceful fallback buffer: a JSONB column on devices lets the API persist
--    impressions even if the DDL above has not been applied on an environment.
--    The API only writes here when the playback_logs insert fails.
alter table public.devices
  add column if not exists impressions_buffer jsonb not null default '[]'::jsonb;
