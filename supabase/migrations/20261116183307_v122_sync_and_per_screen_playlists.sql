-- v1.2.2: per-screen playlist sync metadata (idempotent)
alter table public.devices
  add column if not exists sync_group_id text,
  add column if not exists playlist_started_at timestamptz;

-- Optional index for grouped sync queries
create index if not exists idx_devices_sync_group_id on public.devices(sync_group_id) where sync_group_id is not null;
