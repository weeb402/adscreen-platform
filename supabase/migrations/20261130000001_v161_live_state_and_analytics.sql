-- ==============================================================================
-- v1.6.1: live playback state and enrollment-aware analytics
-- ==============================================================================
-- Heartbeats now report `live_state` (playing/idle), which the API maps to
-- devices.playback_state. Session history records the transition that opened or
-- refreshed a session. Both aggregate RPCs explicitly accept active AND online
-- devices so a live screen is never excluded from VERIFIED PLAYS / UPTIME.
-- ==============================================================================
alter table public.device_sessions
  add column if not exists event_type text not null default 'heartbeat';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'device_sessions_event_type_check'
       and conrelid = 'public.device_sessions'::regclass
  ) then
    alter table public.device_sessions
      add constraint device_sessions_event_type_check
      check (event_type in (
        'heartbeat', 'boot', 'app_start',
        'wifi_connected', 'wifi_lost',
        'internet_verified', 'internet_lost'
      ));
  end if;
end;
$$;

create index if not exists device_sessions_event_type_idx
  on public.device_sessions (device_id, event_type, started_at desc);

comment on column public.device_sessions.event_type is
  'Connection transition that created or refreshed the online session.';
comment on column public.devices.playback_state is
  'Real device playback state reported in heartbeat: idle, syncing, playing, error. v1.6.1 maps live_state playing/idle here.';

-- ------------------------------------------------------------------------------
-- Proof-of-play: only enrolled devices and media owned by the same org count.
-- The status list intentionally includes both `active` and `online`.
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
          join public.devices dev
            on dev.id = p.device_id
           and dev.org_id = p.org_id
           and dev.status::text in ('active', 'online')
          join public.media_assets ma
            on ma.id = p.media_id
           and ma.org_id = p.org_id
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
-- Session uptime: the enrollment join accepts active and online devices.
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
      join public.devices d
        on d.id = s.device_id
       and d.org_id = s.org_id
       and d.status::text in ('active', 'online')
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
                      'event_type', h.event_type,
                      'duration_seconds', h.duration_seconds
                    ) order by h.started_at desc)
               from (
                 select h2.started_at, h2.ended_at, h2.status,
                        h2.event_type, h2.duration_seconds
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
