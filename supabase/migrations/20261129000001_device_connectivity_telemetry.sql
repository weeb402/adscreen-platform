-- ==============================================================================
-- v1.5.0 device connectivity telemetry
-- ==============================================================================
-- Every standee now reports the exact moments it was activated, associated with
-- Wi-Fi and reached the public internet. Internet is only marked verified after
-- the player completes a real HTTPS probe, so a router-only Wi-Fi network can
-- never be reported as online. Every statement is safe to re-run.
-- ==============================================================================

alter table public.devices
  add column if not exists activated_at timestamptz,
  add column if not exists wifi_connected boolean not null default false,
  add column if not exists wifi_connected_at timestamptz,
  add column if not exists has_internet boolean not null default false,
  add column if not exists internet_verified_at timestamptz;

alter table public.device_sessions
  add column if not exists event_type text not null default 'heartbeat';

comment on column public.devices.activated_at is
  'First ISO-8601 UTC moment the player was activated (boot or app start).';
comment on column public.devices.wifi_connected_at is
  'ISO-8601 UTC moment Wi-Fi most recently connected.';
comment on column public.devices.internet_verified_at is
  'ISO-8601 UTC moment the HTTPS internet probe last succeeded.';
comment on column public.device_sessions.event_type is
  'Connection state transition recorded with the heartbeat (heartbeat, wifi_connected, internet_verified).';

create index if not exists device_sessions_event_type_idx
  on public.device_sessions (device_id, event_type, started_at desc);
