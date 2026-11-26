-- Add real playback_state reported by device heartbeat so /client reflects actual standee playback.
alter table public.devices
  add column if not exists playback_state text not null default 'idle';

comment on column public.devices.playback_state is
  'Real device playback state reported in heartbeat: idle, syncing, playing, error.';
