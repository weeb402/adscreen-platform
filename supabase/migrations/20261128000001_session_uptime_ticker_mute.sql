-- ==============================================================================
-- Session-based uptime, persisted ticker settings and canonical device mute
-- ==============================================================================
-- The former analytics query selected every playback row and was silently
-- truncated by PostgREST's 1000-row cap. These RPCs aggregate with SQL
-- COUNT/SUM so play counts and runtimes stay exact at any volume.
-- Device uptime is now derived from explicit online sessions rather than
-- hardware boot time (which is not available on all Android boards).
-- ==============================================================================
alter table public.playback_logs
  add column if not exists event_id text,
  add column if not exists media_title text,
  add column if not exists media_type text,
  add column if not exists duration_ms bigint not null default 0,
  add column if not exists actual_play_ms bigint not null default 0;

alter table public.devices
  add column if not exists is_muted boolean not null default false,
  add column if not exists muted boolean not null default false,
  add column if not exists ticker_enabled boolean not null default false,
  add column if not exists ticker_text text not null default '',
  add column if not exists ticker_bg_color text not null default '#0F172A',
  add column if not exists ticker_text_color text not null default '#FFFFFF',
  add column if not exists ticker_speed text not null default 'normal';

-- Existing screens inherit the legacy is_muted state exactly once. New rows
-- use the canonical `muted = false` default.
update public.devices
   set muted = coalesce(is_muted, false)
 where muted = false and coalesce(is_muted, false) = true;

alter table public.device_groups
  add column if not exists ticker_enabled boolean not null default false,
  add column if not exists ticker_text text not null default '',
  add column if not exists ticker_bg_color text not null default '#0F172A',
  add column if not exists ticker_text_color text not null default '#FFFFFF',
  add column if not exists ticker_speed text not null default 'normal';

create table if not exists public.device_sessions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  started_at timestamptz not null,
  last_ping_at timestamptz not null,
  ended_at timestamptz,
  status text not null default 'online' check (status in ('online', 'offline')),
  duration_seconds bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists device_sessions_device_started_idx
  on public.device_sessions (device_id, started_at desc);
create index if not exists device_sessions_org_started_idx
  on public.device_sessions (org_id, started_at desc);
create index if not exists device_sessions_open_idx
  on public.device_sessions (device_id) where ended_at is null;

alter table public.device_sessions enable row level security;
revoke all on table public.device_sessions from anon, authenticated;
grant select, insert, update, delete on table public.device_sessions to service_role;

-- ------------------------------------------------------------------------------
-- Proof-of-play aggregation. SQL COUNT/SUM replaces the client-side row loop.
-- ------------------------------------------------------------------------------
create or replace function public.proof_of_play_aggregate(
  p_from timestamptz,
  p_org uuid default null,
  p_device uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with filtered as (
    select distinct on (d.device_id, d.dedupe_key)
           d.device_id,
           d.org_id,
           d.media_id,
           coalesce(d.media_title, 'Ad') as media_title,
           coalesce(d.media_type, 'image') as media_type,
           d.started_at,
           coalesce(d.duration_ms, 0)::bigint as duration_ms,
           coalesce(d.actual_play_ms, 0)::bigint as actual_play_ms
      from (
        select p.*, coalesce(p.event_id, p.id::text) as dedupe_key
          from public.playback_logs p
         where p.started_at >= p_from
           and (p_org is null or p.org_id = p_org)
           and (p_device is null or p.device_id = p_device)
      ) d
     order by d.device_id, d.dedupe_key, d.started_at desc
  ),
  per_media as (
    select media_id,
           max(media_title) as media_title,
           max(media_type) as media_type,
           count(*)::bigint as play_count,
           coalesce(sum(duration_ms), 0)::bigint as total_duration_ms,
           coalesce(sum(actual_play_ms), 0)::bigint as total_play_ms
      from filtered
     group by media_id
  ),
  per_device as (
    select device_id,
           count(*)::bigint as play_count,
           coalesce(sum(actual_play_ms), 0)::bigint as total_play_ms,
           max(started_at) as last_played_at
      from filtered
     group by device_id
  )
  select jsonb_build_object(
    'verified_plays', (select coalesce(sum(play_count), 0) from per_media),
    'scheduled_runtime_ms', (select coalesce(sum(total_duration_ms), 0) from per_media),
    'exact_runtime_ms', (select coalesce(sum(total_play_ms), 0) from per_media),
    'per_ad', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'media_id', media_id,
               'media_title', media_title,
               'media_type', media_type,
               'play_count', play_count,
               'total_duration_ms', total_duration_ms,
               'total_play_ms', total_play_ms
             ) order by play_count desc, total_play_ms desc), '[]'::jsonb)
        from per_media
    ),
    'per_device', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'device_id', device_id,
               'play_count', play_count,
               'total_play_ms', total_play_ms,
               'last_played_at', last_played_at
             ) order by total_play_ms desc), '[]'::jsonb)
        from per_device
    )
  );
$$;

-- ------------------------------------------------------------------------------
-- Online-session uptime + status history for /client and /admin analytics.
-- ------------------------------------------------------------------------------
create or replace function public.device_session_summary(
  p_from timestamptz,
  p_to timestamptz default now(),
  p_org uuid default null,
  p_device uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with scoped as (
    select s.*
      from public.device_sessions s
     where (p_org is null or s.org_id = p_org)
       and (p_device is null or s.device_id = p_device)
       and s.started_at < p_to
  ),
  uptime as (
    select device_id,
           coalesce(sum(
             extract(epoch from (
               least(coalesce(ended_at, p_to), p_to) - greatest(started_at, p_from)
             )) * 1000
           )::bigint, 0)::bigint as uptime_ms
      from scoped
     where coalesce(ended_at, p_to) > p_from
     group by device_id
  ),
  latest as (
    select distinct on (device_id)
           device_id, started_at, last_ping_at, ended_at, status, duration_seconds
      from scoped
     order by device_id, started_at desc
  ),
  device_ids as (
    select device_id from latest
    union
    select device_id from uptime
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'device_id', ids.device_id,
           'status', coalesce(l.status, 'offline'),
           'on_since', case when coalesce(l.status, 'offline') = 'online' then l.started_at end,
           'off_since', case when coalesce(l.status, 'offline') = 'offline' then l.ended_at end,
           'last_ping_at', l.last_ping_at,
           'uptime_ms', coalesce(u.uptime_ms, 0),
           'sessions', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'started_at', h.started_at,
                      'ended_at', h.ended_at,
                      'status', h.status,
                      'duration_seconds', h.duration_seconds
                    ) order by h.started_at desc)
               from (
                 select h2.started_at, h2.ended_at, h2.status, h2.duration_seconds
                   from scoped h2
                  where h2.device_id = ids.device_id
                  order by h2.started_at desc
                  limit 20
               ) h
           ), '[]'::jsonb)
         )), '[]'::jsonb)
    from device_ids ids
    left join latest l on l.device_id = ids.device_id
    left join uptime u on u.device_id = ids.device_id;
$$;

revoke all on function public.proof_of_play_aggregate(timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.proof_of_play_aggregate(timestamptz, uuid, uuid) to service_role;
revoke all on function public.device_session_summary(timestamptz, timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.device_session_summary(timestamptz, timestamptz, uuid, uuid) to service_role;