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

  if v_device.status != 'active' then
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

-- 2. STORAGE BUCKET CONFIGURATION & POLICIES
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
end;
$$;

-- Storage RLS policies (conditional on storage.objects table existing)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    -- Enable RLS on storage.objects
    execute 'alter table storage.objects enable row level security';

    -- Drop existing media policies if any to prevent conflicts
    execute 'drop policy if exists media_select_policy on storage.objects';
    execute 'drop policy if exists media_insert_policy on storage.objects';
    execute 'drop policy if exists media_delete_policy on storage.objects';

    -- Policy: Read media only if caller belongs to organization (path prefix = {org_id}/...)
    execute 'create policy media_select_policy on storage.objects for select to authenticated
      using (
        bucket_id = ''media''
        and public.is_org_member((storage.foldername(name))[1]::uuid, ''viewer'')
      )';

    -- Policy: Insert media only if caller is editor+ of organization
    execute 'create policy media_insert_policy on storage.objects for insert to authenticated
      with check (
        bucket_id = ''media''
        and public.is_org_member((storage.foldername(name))[1]::uuid, ''editor'')
      )';

    -- Policy: Delete media only if caller is editor+ of organization
    execute 'create policy media_delete_policy on storage.objects for delete to authenticated
      using (
        bucket_id = ''media''
        and public.is_org_member((storage.foldername(name))[1]::uuid, ''editor'')
      )';
  end if;
end;
$$;
