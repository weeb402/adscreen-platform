-- ==============================================================================
-- Remote Orientation & Mute Controls
-- ==============================================================================
-- Adds the tenant-controlled display settings consumed by Android 7-10 players.
-- Existing "auto" devices become portrait; mute defaults to on for showrooms.
-- ==============================================================================

alter type public.orientation_mode add value if not exists 'reverse_portrait';

alter table public.devices
  alter column orientation set default 'portrait',
  add column if not exists is_muted boolean not null default true;

update public.devices
   set orientation = 'portrait'
 where orientation = 'auto';
