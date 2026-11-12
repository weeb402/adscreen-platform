-- Migration: 20261103000001_leads_table.sql
-- Description: Creates the leads capture table for the marketing landing page with strict RLS

create table if not exists public.leads (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email text not null,
    phone text null,
    business_type text not null,
    message text null,
    consent boolean not null check (consent = true),
    source text not null default 'landing_page',
    created_at timestamptz not null default now(),
    ip_hash text null
);

-- Indexes for lead triage and rate-limit tracking
create index if not exists idx_leads_created_at on public.leads(created_at desc);
create index if not exists idx_leads_email on public.leads(email);
create index if not exists idx_leads_ip_hash on public.leads(ip_hash);

-- Enable Row Level Security (RLS)
alter table public.leads enable row level security;

-- Strict Security Policies:
-- 1. Anonymous users can ONLY insert leads with positive consent
create policy leads_insert_anon on public.leads
    for insert
    to anon, authenticated
    with check (
        consent = true
        and length(trim(name)) > 0
        and length(trim(email)) > 3
        and business_type in ('Retail', 'Café or restaurant', 'Clinic', 'Salon', 'Showroom', 'Events', 'Other')
    );

-- 2. NO SELECT policy for anon (prevents competitor data scraping)
-- Only service_role can select/read all leads
create policy leads_service_role_all on public.leads
    for all
    to service_role
    using (true)
    with check (true);
