-- P0: remove self-service role escalation.
--
-- Supabase users can edit their own raw_user_meta_data through the Auth API.
-- Platform authorization must therefore read only raw_app_meta_data, which is
-- writable exclusively by the service role.

-- Backfill existing legacy roles/status into app_metadata once so already
-- provisioned admins/clients do not lose access after this migration.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'auth'
      and table_name = 'users'
      and column_name in ('raw_user_meta_data', 'raw_app_meta_data')
    group by table_name
    having count(*) = 2
  ) then
    update auth.users u
    set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object(
        'role', coalesce(
          nullif(u.raw_user_meta_data ->> 'role', ''),
          nullif(u.raw_app_meta_data ->> 'role', ''),
          'client'
        ),
        'status', coalesce(
          nullif(u.raw_user_meta_data ->> 'status', ''),
          nullif(u.raw_app_meta_data ->> 'status', ''),
          'active'
        )
      )
    where coalesce(nullif(u.raw_app_meta_data ->> 'role', ''), '') = ''
       or coalesce(nullif(u.raw_app_meta_data ->> 'status', ''), '') = '';
  end if;
end $$;

create or replace function public.is_super_admin()
returns boolean
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_claims jsonb := '{}'::jsonb;
  v_role text;
begin
  -- auth.jwt() is Supabase's signed JWT payload. It contains app_metadata,
  -- never a user-editable user_metadata claim.
  if to_regprocedure('auth.jwt()') is not null then
    begin
      execute 'select auth.jwt()' into v_claims;
    exception when others then
      v_claims := '{}'::jsonb;
    end;
  end if;

  v_role := coalesce(
    nullif(v_claims -> 'app_metadata' ->> 'platform_role', ''),
    nullif(v_claims -> 'app_metadata' ->> 'role', ''),
    ''
  );

  return v_role = 'super_admin';
end;
$$;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

-- Align with the canonical device/claim response: newly paired screens should
-- desire kiosk mode. Existing rows are intentionally left untouched.
alter table public.devices alter column kiosk_desired set default true;
