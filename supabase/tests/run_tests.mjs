import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runTestSuite() {
  console.log('--- Initializing Real Postgres Engine (PGlite WebAssembly Postgres 16) ---');
  const db = new PGlite();

  // 1. Setup mock auth schema matching Supabase Auth
  console.log('Step 1: Setting up mock auth schema & users...');
  await db.exec(`
    -- Create standard Supabase roles if not present
    do $$
    begin
      if not exists (select from pg_roles where rolname = 'anon') then
        create role anon;
      end if;
      if not exists (select from pg_roles where rolname = 'authenticated') then
        create role authenticated;
      end if;
      if not exists (select from pg_roles where rolname = 'service_role') then
        create role service_role;
      end if;
    end;
    $$;

    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text unique,
      created_at timestamptz default now()
    );

    -- Mock Supabase auth.uid() function with session variable support
    create or replace function auth.uid() returns uuid as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$ language sql stable;

    -- Mock Supabase auth.role() function
    create or replace function auth.role() returns text as $$
      select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon');
    $$ language sql stable;
  `);

  // 2. Apply Migration 1 (Schema, Enums, Tables, RLS)
  console.log('Step 2: Applying migration 20261102000001_initial_schema.sql...');
  const mig1 = fs.readFileSync(path.join(__dirname, '../migrations/20261102000001_initial_schema.sql'), 'utf8');
  await db.exec(mig1);
  console.log('✓ Migration 1 applied cleanly.');

  // 3. Apply Migration 2 (Manifest Resolver & Storage)
  console.log('Step 3: Applying migration 20261102000002_manifest_resolver_and_storage.sql...');
  const mig2 = fs.readFileSync(path.join(__dirname, '../migrations/20261102000002_manifest_resolver_and_storage.sql'), 'utf8');
  await db.exec(mig2);
  console.log('✓ Migration 2 applied cleanly.');

  // 4. Test RLS & Security Policies
  console.log('\n--- Step 4: Running Security & Row Level Security (RLS) Tests ---');

  const userOwnerA = crypto.randomUUID();
  const userAdminA = crypto.randomUUID();
  const userEditorA = crypto.randomUUID();
  const userViewerA = crypto.randomUUID();
  const userOtherB = crypto.randomUUID();

  await db.exec(`
    insert into auth.users (id, email) values
      ('${userOwnerA}', 'owner@orga.com'),
      ('${userAdminA}', 'admin@orga.com'),
      ('${userEditorA}', 'editor@orga.com'),
      ('${userViewerA}', 'viewer@orga.com'),
      ('${userOtherB}', 'other@orgb.com');
  `);

  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const groupA = crypto.randomUUID();
  const groupB = crypto.randomUUID();
  const deviceA1 = crypto.randomUUID();
  const deviceB1 = crypto.randomUUID();

  await db.exec(`
    insert into public.organizations (id, name, slug) values
      ('${orgA}', 'Organization A', 'org-a'),
      ('${orgB}', 'Organization B', 'org-b');

    insert into public.org_members (org_id, user_id, role) values
      ('${orgA}', '${userOwnerA}', 'owner'),
      ('${orgA}', '${userAdminA}', 'admin'),
      ('${orgA}', '${userEditorA}', 'editor'),
      ('${orgA}', '${userViewerA}', 'viewer'),
      ('${orgB}', '${userOtherB}', 'owner');

    insert into public.device_groups (id, org_id, name) values
      ('${groupA}', '${orgA}', 'Lobby Screens'),
      ('${groupB}', '${orgB}', 'Store Screens');

    insert into public.devices (id, org_id, name, status, group_id) values
      ('${deviceA1}', '${orgA}', 'Screen 1', 'active', '${groupA}'),
      ('${deviceB1}', '${orgB}', 'Screen B1', 'active', '${groupB}');

    insert into public.device_credentials (device_id, secret_hash) values
      ('${deviceA1}', 'hash_secret_a1'),
      ('${deviceB1}', 'hash_secret_b1');
  `);

  async function asUser(userId, role = 'authenticated', fn) {
    if (userId) {
      await db.exec(`set request.jwt.claim.sub = '${userId}'; set request.jwt.claim.role = '${role}'; set role authenticated;`);
    } else {
      await db.exec(`set request.jwt.claim.sub = ''; set request.jwt.claim.role = 'anon'; set role anon;`);
    }
    try {
      return await fn();
    } finally {
      await db.exec(`reset role; set request.jwt.claim.sub = ''; set request.jwt.claim.role = '';`);
    }
  }

  // TEST 1: Anonymous cannot read devices
  await asUser(null, 'anon', async () => {
    const res = await db.query('select count(*) as count from public.devices;');
    if (parseInt(res.rows[0].count) !== 0) throw new Error('FAIL: Anon was able to read devices!');
    console.log('✓ TEST 1: Anonymous users cannot read tenant tables (RLS enforced).');
  });

  // TEST 2: Cross-tenant isolation (User in Org B cannot read Org A devices)
  await asUser(userOtherB, 'authenticated', async () => {
    const res = await db.query('select * from public.devices;');
    if (res.rows.some(d => d.org_id === orgA)) throw new Error('FAIL: User B read Org A devices!');
    if (!res.rows.some(d => d.org_id === orgB)) throw new Error('FAIL: User B cannot read own devices!');
    console.log('✓ TEST 2: Cross-tenant isolation: Org B user cannot see Org A devices.');
  });

  // TEST 3: Cross-tenant write block (User B cannot insert device into Org A)
  await asUser(userOtherB, 'authenticated', async () => {
    let failed = false;
    try {
      await db.query(`insert into public.devices (org_id, name) values ('${orgA}', 'Malicious Device');`);
    } catch {
      failed = true;
    }
    if (!failed) throw new Error('FAIL: User B was able to insert device into Org A!');
    console.log('✓ TEST 3: Cross-tenant write prevented by RLS.');
  });

  // TEST 4: Role permissions: Viewer cannot create media or devices
  await asUser(userViewerA, 'authenticated', async () => {
    let failed = false;
    try {
      await db.query(`insert into public.devices (org_id, name) values ('${orgA}', 'Device by Viewer');`);
    } catch {
      failed = true;
    }
    if (!failed) throw new Error('FAIL: Viewer was able to create device!');
    console.log('✓ TEST 4: Viewer role cannot insert devices.');
  });

  // TEST 5: Role permissions: Editor can create media, but cannot manage devices
  await asUser(userEditorA, 'authenticated', async () => {
    // Media insert should succeed
    await db.query(`
      insert into public.media_assets (org_id, type, title, mime_type)
      values ('${orgA}', 'image', 'Banner 1', 'image/png');
    `);

    // Device insert should fail
    let deviceInsertFailed = false;
    try {
      await db.query(`insert into public.devices (org_id, name) values ('${orgA}', 'Device by Editor');`);
    } catch {
      deviceInsertFailed = true;
    }
    if (!deviceInsertFailed) throw new Error('FAIL: Editor was able to insert device!');
    console.log('✓ TEST 5: Editor can create media assets but is blocked from device management.');
  });

  // TEST 6: Role permissions: Admin can create devices
  await asUser(userAdminA, 'authenticated', async () => {
    const newDevId = crypto.randomUUID();
    await db.query(`insert into public.devices (id, org_id, name) values ('${newDevId}', '${orgA}', 'Screen 3 by Admin');`);
    console.log('✓ TEST 6: Admin can create devices for their organization.');
  });

  // TEST 7: Zero client access to device_credentials
  await asUser(userAdminA, 'authenticated', async () => {
    const res = await db.query('select count(*) as count from public.device_credentials;');
    if (parseInt(res.rows[0].count) !== 0) throw new Error('FAIL: Client read device_credentials!');
    console.log('✓ TEST 7: device_credentials has NO client access (returned 0 rows for admin).');
  });

  // 5. Test Manifest Resolver Stored Procedure
  console.log('\n--- Step 5: Testing Manifest Resolver Stored Procedure ---');

  const media1 = crypto.randomUUID();
  const media2 = crypto.randomUUID();
  const playlist1 = crypto.randomUUID();
  const playlist2 = crypto.randomUUID();
  const fallbackPlaylist = crypto.randomUUID();
  const campaignGroup = crypto.randomUUID();
  const campaignDevice = crypto.randomUUID();

  await db.exec(`
    -- Media asset 1 (Image) and 2 (Video)
    insert into public.media_assets (id, org_id, type, title, mime_type, sha256, duration_ms) values
      ('${media1}', '${orgA}', 'image', 'Image Slide 1', 'image/jpeg', 'sha256_mock_1', 8000),
      ('${media2}', '${orgA}', 'video', 'Promo Video', 'video/mp4', 'sha256_mock_2', 15000);

    -- Playlists
    insert into public.playlists (id, org_id, name) values
      ('${playlist1}', '${orgA}', 'Default Group Playlist'),
      ('${playlist2}', '${orgA}', 'High Priority Device Playlist'),
      ('${fallbackPlaylist}', '${orgA}', 'Fallback Idle Playlist');

    insert into public.playlist_items (playlist_id, org_id, media_id, position, duration_seconds) values
      ('${playlist1}', '${orgA}', '${media1}', 1, 10),
      ('${playlist2}', '${orgA}', '${media2}', 1, 15);

    -- Campaign 1 (Group assignment, priority 5)
    insert into public.campaigns (id, org_id, name, playlist_id, status, priority, starts_at) values
      ('${campaignGroup}', '${orgA}', 'Campaign Group', '${playlist1}', 'active', 5, now() - interval '1 hour');

    insert into public.campaign_assignments (org_id, campaign_id, group_id) values
      ('${orgA}', '${campaignGroup}', '${groupA}');
  `);

  // RESOLVER TEST 1: Group assignment resolves when no direct device assignment exists
  const res1 = await db.query(`select public.resolve_device_manifest('${deviceA1}') as manifest;`);
  const m1 = res1.rows[0].manifest;
  if (m1.campaign_id !== campaignGroup) throw new Error('FAIL: Group campaign was not resolved!');
  if (m1.items.length !== 1 || m1.items[0].type !== 'image') throw new Error('FAIL: Manifest item 1 invalid!');
  console.log('✓ RESOLVER TEST 1: Group assignment resolved playlist items correctly.');

  // RESOLVER TEST 2: Device assignment beats group assignment
  await db.exec(`
    insert into public.campaigns (id, org_id, name, playlist_id, status, priority, starts_at) values
      ('${campaignDevice}', '${orgA}', 'Direct Device Campaign', '${playlist2}', 'active', 1, now() - interval '30 minutes');

    insert into public.campaign_assignments (org_id, campaign_id, device_id) values
      ('${orgA}', '${campaignDevice}', '${deviceA1}');
  `);

  const res2 = await db.query(`select public.resolve_device_manifest('${deviceA1}') as manifest;`);
  const m2 = res2.rows[0].manifest;
  if (m2.campaign_id !== campaignDevice) throw new Error('FAIL: Direct device assignment did not beat group assignment!');
  if (m2.items[0].type !== 'video') throw new Error('FAIL: Video item not returned for device assignment!');
  console.log('✓ RESOLVER TEST 2: Direct device assignment beats group assignment.');

  // RESOLVER TEST 3: Paused device returns paused flag and empty playlist
  await db.exec(`update public.devices set paused = true where id = '${deviceA1}';`);
  const res3 = await db.query(`select public.resolve_device_manifest('${deviceA1}') as manifest;`);
  const m3 = res3.rows[0].manifest;
  if (!m3.paused || m3.items.length !== 0) throw new Error('FAIL: Paused device did not return empty playlist!');
  console.log('✓ RESOLVER TEST 3: Paused device returns paused=true and empty items.');

  // RESOLVER TEST 4: Fallback playlist when campaign is paused
  await db.exec(`
    update public.devices set paused = false where id = '${deviceA1}';
    update public.campaigns set status = 'paused' where org_id = '${orgA}';
    insert into public.device_fallback_playlists (device_id, playlist_id) values
      ('${deviceA1}', '${fallbackPlaylist}');
  `);
  const res4 = await db.query(`select public.resolve_device_manifest('${deviceA1}') as manifest;`);
  const m4 = res4.rows[0].manifest;
  if (m4.playlist_id !== fallbackPlaylist) throw new Error('FAIL: Fallback playlist was not activated!');
  console.log('✓ RESOLVER TEST 4: Fallback playlist resolves when campaigns are inactive.');

  console.log('\n======================================================');
  console.log('ALL PHASE 1 DATABASE, RLS & RESOLVER TESTS PASSED (11/11)');
  console.log('======================================================\n');
}

runTestSuite().catch(err => {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exit(1);
});
