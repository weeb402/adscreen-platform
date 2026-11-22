-- ==============================================================================
-- Live Screen Preview (Android 7-10 reliability upgrade)
-- ==============================================================================
-- Adds device record fields for the lightweight 360px JPEG snapshot uploaded
-- by Android players. Snapshots live in the existing private `media` bucket
-- and are exposed only through short-lived signed URLs generated server-side
-- with the service role. RLS on public.devices is unchanged.
-- ==============================================================================

alter type public.command_type add value if not exists 'capture_snapshot';

alter table public.devices
  add column if not exists snapshot_storage_path text,
  add column if not exists snapshot_captured_at timestamptz;

create index if not exists devices_snapshot_captured_at_idx
  on public.devices (snapshot_captured_at desc)
  where snapshot_storage_path is not null;

-- Reassert that the shared media bucket remains private. Signed URLs are the
-- only way portal clients can read snapshots.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets
       set public = false
     where name = 'media'
       and public is distinct from false;
  end if;
exception when others then
  null;
end;
$$;
