-- ==============================================================================
-- AdScreen Platform v1.6.0
--   1. Treat an actively polling screen as enrolled via status = 'online'.
--   2. Make proof-of-play dedupe work with either historic unique index.
-- Idempotent: safe to re-run on any environment.
-- ==============================================================================

-- A successful manifest/heartbeat is proof of presence. Persisting status
-- 'online' must not be rejected by the status enum, and every enrollment gate
-- must keep accepting the original 'active' value.
do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_enum e on e.enumtypid = t.oid
    where t.typnamespace = 'public'::regnamespace
      and t.typname = 'device_status'
      and e.enumlabel = 'online'
  ) then
    alter type public.device_status add value 'online';
  end if;
end $$;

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

  -- Compare as text so this function can be created in the same migration that
  -- adds the new enum value (Postgres cannot use a brand-new enum label until
  -- the adding transaction commits).
  if v_device.status::text not in ('active', 'online') then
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

-- Different environments shipped different conflict targets for the same
-- playback_logs table. Creating both constraints lets the ingest route upsert
-- with either one instead of silently falling back to an invisible buffer.
create unique index if not exists playback_logs_device_event_id_key
  on public.playback_logs (device_id, event_id)
  where event_id is not null;

create unique index if not exists playback_logs_device_idempotency_key_key
  on public.playback_logs (device_id, idempotency_key);
