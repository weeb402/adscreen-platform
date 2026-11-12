-- ==============================================================================
-- AdScreen Platform: Player Security, Pairing & Tenancy RLS Migration
-- Migration: 20261106000001_player_security_and_rls.sql
-- ==============================================================================

-- 1. Ensure indexes for high-speed device lookup and heartbeat polling
create index if not exists idx_pairing_codes_code_hash on public.pairing_codes (code_hash);
create index if not exists idx_pairing_codes_device_id on public.pairing_codes (device_id);
create index if not exists idx_device_commands_pending on public.device_commands (device_id, status) where status = 'pending';
create index if not exists idx_device_credentials_device_id on public.device_credentials (device_id);
create index if not exists idx_campaign_assignments_device on public.campaign_assignments (device_id);
create index if not exists idx_campaign_assignments_group on public.campaign_assignments (group_id);

-- 2. Secure RLS policies verification
-- CRITICAL SECURITY RULE: device_credentials, pairing_codes, device_pin_policies
-- MUST NOT have client-facing policies for public/anon/authenticated roles.
-- Only accessible via service_role and verified server-side security definer functions!
alter table public.device_credentials enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.device_pin_policies enable row level security;
alter table public.devices enable row level security;
alter table public.device_commands enable row level security;
alter table public.device_events enable row level security;
alter table public.media_assets enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_assignments enable row level security;

-- Drop any accidentally permissive policies on sensitive tables if they exist
drop policy if exists "pairing_codes_public_read" on public.pairing_codes;
drop policy if exists "pairing_codes_anon_read" on public.pairing_codes;
drop policy if exists "device_credentials_public_read" on public.device_credentials;
drop policy if exists "device_credentials_anon_read" on public.device_credentials;

-- 3. Automatic Organization Provisioning RPC (Idempotent)
create or replace function public.create_organization_for_user(org_name text, org_slug text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_org_id uuid;
  existing_member record;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  -- Check if user already belongs to an organization
  select org_id, role into existing_member
  from public.org_members
  where user_id = auth.uid()
  limit 1;

  if found then
    return existing_member.org_id;
  end if;

  -- Create new organization
  insert into public.organizations (name, slug)
  values (org_name, org_slug)
  returning id into new_org_id;

  -- Assign user as Owner
  insert into public.org_members (org_id, user_id, role)
  values (new_org_id, auth.uid(), 'owner');

  -- Create default screen group
  insert into public.device_groups (org_id, name, description)
  values (new_org_id, 'All Standees', 'Default screen group for standees and displays');

  return new_org_id;
end;
$$;
