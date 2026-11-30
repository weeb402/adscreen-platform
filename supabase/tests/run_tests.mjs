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
      created_at timestamptz default now(),
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      raw_app_meta_data jsonb not null default '{}'::jsonb
    );

    -- Mock Supabase auth.uid() function with session variable support
    create or replace function auth.uid() returns uuid as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$ language sql stable;

    -- Mock Supabase auth.role() function
    create or replace function auth.role() returns text as $$
      select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon');
    $$ language sql stable;

    -- Mock the signed JWT payload. Supabase's auth.jwt() returns the full JWT
    -- object; is_super_admin() reads only its app_metadata claim.
    create or replace function auth.jwt() returns jsonb as $$
      select jsonb_build_object(
        'app_metadata',
        coalesce(
          nullif(current_setting('request.jwt.claim.app_metadata', true), '')::jsonb,
          '{}'::jsonb
        )
      );
    $$ language sql stable;

    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    grant execute on function auth.role() to anon, authenticated, service_role;
    grant execute on function auth.jwt() to anon, authenticated, service_role;
  `);

  // 2. Apply every migration in filename order (schema, resolver, leads,
  //    player security, and command/manifest alignment).
  console.log('Step 2: Applying all migrations in sorted order...');
  const migrationsDir = path.join(__dirname, '../migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    console.log(`  → ${file}`);
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
    console.log(`  ✓ ${file} applied cleanly.`);
  }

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
      await db.exec(`reset role; set request.jwt.claim.sub = ''; set request.jwt.claim.role = ''; set request.jwt.claim.app_metadata = '';`);
    }
  }

  async function asClaimedRole(role, fn) {
    await db.exec(`set request.jwt.claim.role = '${role}';`);
    try {
      return await fn();
    } finally {
      await db.exec(`set request.jwt.claim.role = '';`);
    }
  }

  async function asUserWithAppMetadata(userId, appMetadata, fn) {
    const metadataJson = JSON.stringify(appMetadata);
    await db.exec(`
      set request.jwt.claim.sub = '${userId}';
      set request.jwt.claim.role = 'authenticated';
      set request.jwt.claim.app_metadata = '${metadataJson}';
      set role authenticated;
    `);
    try {
      return await fn();
    } finally {
      await db.exec(`reset role; set request.jwt.claim.sub = ''; set request.jwt.claim.role = ''; set request.jwt.claim.app_metadata = '';`);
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

  // TEST 8: Self-service user_metadata cannot escalate platform privileges.
  const escalationUser = crypto.randomUUID();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
    values (
      '${escalationUser}',
      'escalation@orga.com',
      '{"role":"client"}'::jsonb,
      '{"role":"client"}'::jsonb
    );
  `);

  // Simulate the self-escalation attempt at the auth-storage layer. The
  // decisive check below runs with a signed client JWT (app_metadata role
  // client), so a user-controlled metadata value must still be ignored.
  await db.exec(`
    update auth.users
    set raw_user_meta_data = raw_user_meta_data
      || '{"role":"super_admin","platform_role":"super_admin"}'::jsonb
    where id = '${escalationUser}';
  `);

  await asUserWithAppMetadata(
    escalationUser,
    { role: "client", status: "active" },
    async () => {
      const res = await db.query('select public.is_super_admin() as is_admin;');
      if (res.rows[0].is_admin) {
        throw new Error('FAIL: user_metadata.role=super_admin granted SQL super admin!');
      }
      console.log('✓ TEST 8: Self-declared user_metadata.role cannot grant super admin.');
    }
  );

  await asUserWithAppMetadata(
    escalationUser,
    { role: "super_admin", status: "active" },
    async () => {
      const res = await db.query('select public.is_super_admin() as is_admin;');
      if (!res.rows[0].is_admin) {
        throw new Error('FAIL: app_metadata.role=super_admin was not honored!');
      }
      console.log('✓ TEST 9: Service-controlled app_metadata.role still grants super admin.');
    }
  );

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

  // Canonical Android contract fields (duration_ms / fit_mode / order_index /
  // media_id) must be present on every item.
  const canonical1 = m1.items[0];
  if (canonical1.media_id !== media1) throw new Error('FAIL: media_id missing from manifest item!');
  if (canonical1.duration_ms !== 10000) throw new Error(`FAIL: duration_ms expected 10000, got ${canonical1.duration_ms}`);
  if (canonical1.fit_mode !== 'contain') throw new Error(`FAIL: fit_mode expected contain, got ${canonical1.fit_mode}`);
  if (canonical1.order_index !== 1) throw new Error(`FAIL: order_index expected 1, got ${canonical1.order_index}`);
  console.log('✓ RESOLVER TEST 1: Group assignment resolved canonical manifest fields.');

  // RESOLVER TEST 2: Device assignment beats group assignment
  await db.exec(`
    insert into public.campaigns (id, org_id, name, playlist_id, status, priority, starts_at) values
      ('${campaignDevice}', '${orgA}', 'Direct Device Campaign', '${playlist2}', 'active', 1, now() - interval '30 minutes');

    insert into public.campaign_assignments (org_id, campaign_id, device_id) values
      ('${orgA}', '${campaignDevice}', '${deviceA1}');

    -- Second item at a later position verifies order_index ordering.
    insert into public.playlist_items (playlist_id, org_id, media_id, position, duration_seconds, fit) values
      ('${playlist2}', '${orgA}', '${media1}', 2, 5, 'cover');
  `);

  const res2 = await db.query(`select public.resolve_device_manifest('${deviceA1}') as manifest;`);
  const m2 = res2.rows[0].manifest;
  if (m2.campaign_id !== campaignDevice) throw new Error('FAIL: Direct device assignment did not beat group assignment!');
  if (m2.items.length !== 2) throw new Error(`FAIL: expected 2 ordered items, got ${m2.items.length}`);
  if (m2.items[0].type !== 'video') throw new Error('FAIL: Video item not returned first for device assignment!');
  if (m2.items[0].order_index !== 1 || m2.items[1].order_index !== 2) {
    throw new Error('FAIL: Manifest items were not ordered by order_index!');
  }
  if (m2.items[0].duration_ms !== 15000) throw new Error(`FAIL: video duration_ms expected 15000, got ${m2.items[0].duration_ms}`);
  if (m2.items[1].fit_mode !== 'cover') throw new Error(`FAIL: cover fit_mode not preserved, got ${m2.items[1].fit_mode}`);
  console.log('✓ RESOLVER TEST 2: Device assignment wins and items are ordered by order_index.');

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

  // ==========================================================================
  // Step 6: Playback commands, ack persistence, and heartbeat state
  // ==========================================================================
  console.log('\n--- Step 6: Playback Commands, Ack Persistence & Heartbeat State ---');

  const commandId = crypto.randomUUID();

  await asUser(userOwnerA, 'authenticated', async () => {
    // `play` and `stop` must be valid enum values after migration 5.
    await db.query(`
      insert into public.device_commands (id, org_id, device_id, type, payload, status)
      values ('${commandId}', '${orgA}', '${deviceA1}', 'play', '{}'::jsonb, 'pending');
    `);
    await db.query(`
      insert into public.device_commands (org_id, device_id, type, payload, status)
      values ('${orgA}', '${deviceA1}', 'stop', '{}'::jsonb, 'pending');
    `);

    // Device acknowledges the command.
    await db.query(`
      update public.device_commands
      set status = 'succeeded', acked_at = now(), result_message = 'ok'
      where id = '${commandId}';
    `);
  });

  const acked = await db.query(`
    select status, acked_at, result_message
    from public.device_commands
    where id = '${commandId}';
  `);
  if (acked.rows[0].status !== 'succeeded' || !acked.rows[0].acked_at) {
    throw new Error('FAIL: Command ack was not persisted!');
  }

  // Ack events are stored with kind + idempotency_key and are idempotent.
  await db.exec(`
    insert into public.device_events
      (org_id, device_id, idempotency_key, kind, payload, occurred_at)
    values
      ('${orgA}', '${deviceA1}', 'ack:${commandId}', 'command_ack', '{"status":"succeeded"}'::jsonb, '2026-11-12T10:00:00Z');
  `);

  let duplicateAckRejected = false;
  try {
    await db.exec(`
      insert into public.device_events
        (org_id, device_id, idempotency_key, kind, payload, occurred_at)
      values
        ('${orgA}', '${deviceA1}', 'ack:${commandId}', 'command_ack', '{"status":"succeeded"}'::jsonb, '2026-11-12T10:00:01Z');
    `);
  } catch {
    duplicateAckRejected = true;
  }
  if (!duplicateAckRejected) throw new Error('FAIL: Duplicate command ack was accepted!');

  // Heartbeat state is persisted as real booleans.
  await db.exec(`
    update public.devices
    set kiosk_desired = false, paused = true, last_seen_at = now()
    where id = '${deviceA1}';
  `);
  const heartbeatState = await db.query(`
    select kiosk_desired, paused, last_seen_at
    from public.devices
    where id = '${deviceA1}';
  `);
  if (heartbeatState.rows[0].kiosk_desired !== false) {
    throw new Error('FAIL: kiosk_desired was not persisted as false!');
  }
  if (heartbeatState.rows[0].paused !== true) {
    throw new Error('FAIL: paused was not persisted as true!');
  }
  console.log('✓ TEST 8: play/stop commands dispatch, ack persists once, heartbeat state is truthful.');

  // ==========================================================================
  // Step 7: Cross-tenant IDOR regression
  // ==========================================================================
  console.log('\n--- Step 7: Cross-Tenant IDOR Regression ---');

  let resolverBlocked = false;
  await asUser(userOtherB, 'authenticated', async () => {
    try {
      await db.query(`select public.resolve_device_manifest('${deviceA1}');`);
    } catch {
      resolverBlocked = true;
    }
  });
  if (!resolverBlocked) {
    throw new Error('FAIL: Org B was able to call the manifest resolver for Org A!');
  }

  let crossOrgDeviceBlocked = false;
  await asUser(userOwnerA, 'authenticated', async () => {
    try {
      // Own org_id but another tenant's device_id must be rejected by the
      // device/org consistency trigger.
      await db.query(`
        insert into public.device_commands (org_id, device_id, type, payload, status)
        values ('${orgA}', '${deviceB1}', 'play', '{}'::jsonb, 'pending');
      `);
    } catch {
      crossOrgDeviceBlocked = true;
    }
  });
  if (!crossOrgDeviceBlocked) {
    throw new Error('FAIL: Command was attached to another tenant device!');
  }

  await asUser(userOtherB, 'authenticated', async () => {
    const res = await db.query(`
      select id from public.device_commands where id = '${commandId}';
    `);
    if (res.rows.length !== 0) {
      throw new Error('FAIL: Org B could read an Org A command!');
    }
  });
  console.log('✓ TEST 9: Resolver RPC, command rows, and tenant devices are IDOR-safe.');

  // ==========================================================================
  // Step 8: Leads RLS & UTF-8/ASCII business-type handling
  // ==========================================================================
  console.log('\n--- Step 8: Leads RLS & Encoding ---');

  await asUser(null, 'anon', async () => {
    const stamp = Date.now();
    await db.query(`
      insert into public.leads (name, email, business_type, consent)
      values ('Lead One', 'lead-${stamp}@example.com', 'Café or restaurant', true);
    `);
    await db.query(`
      insert into public.leads (name, email, business_type, consent)
      values ('Lead Two', 'ascii-${stamp}@example.com', 'Cafe or restaurant', true);
    `);

    let invalidBusinessTypeBlocked = false;
    try {
      await db.query(`
        insert into public.leads (name, email, business_type, consent)
        values ('Bad Lead', 'bad-${stamp}@example.com', 'Not a business', true);
      `);
    } catch {
      invalidBusinessTypeBlocked = true;
    }
    if (!invalidBusinessTypeBlocked) {
      throw new Error('FAIL: Lead with invalid business_type was accepted!');
    }

    let missingConsentBlocked = false;
    try {
      await db.query(`
        insert into public.leads (name, email, business_type, consent)
        values ('No Consent', 'noconsent-${stamp}@example.com', 'Retail', false);
      `);
    } catch {
      missingConsentBlocked = true;
    }
    if (!missingConsentBlocked) {
      throw new Error('FAIL: Lead without consent was accepted!');
    }

    const read = await db.query('select count(*) as count from public.leads;');
    if (parseInt(read.rows[0].count, 10) !== 0) {
      throw new Error('FAIL: Anonymous user could read leads!');
    }
  });
  console.log('✓ TEST 10: Leads accept UTF-8/ASCII business types, reject invalid input, and block reads.');

  // ==========================================================================
  // Step 9: Commercial plan protection and hard quotas
  // ==========================================================================
  console.log('\n--- Step 9: Plan Protection & Hard Quotas ---');

  let planMutationBlocked = false;
  await asClaimedRole('authenticated', async () => {
    try {
      await db.query(`
        update public.organizations set max_screens = 99 where id = '${orgA}';
      `);
    } catch {
      planMutationBlocked = true;
    }
  });
  if (!planMutationBlocked) {
    throw new Error('FAIL: Client role was able to change plan quota fields!');
  }

  await asClaimedRole('service_role', async () => {
    await db.query(`
      update public.organizations
      set max_screens = 1, max_storage_bytes = 1048576
      where id = '${orgB}';
    `);
  });
  const protectedOrg = await db.query(`
    select max_screens, max_storage_bytes
    from public.organizations
    where id = '${orgB}';
  `);
  if (
    protectedOrg.rows[0].max_screens !== 1 ||
    Number(protectedOrg.rows[0].max_storage_bytes) !== 1048576
  ) {
    throw new Error('FAIL: Service role could not update plan quota fields!');
  }
  console.log('✓ TEST 11: Only service_role can change plan/quota fields.');

  const overQuotaDevice = crypto.randomUUID();
  let screenQuotaBlocked = false;
  try {
    await db.query(`
      insert into public.devices (id, org_id, name, status)
      values ('${overQuotaDevice}', '${orgB}', 'Over Quota Screen', 'active');
    `);
  } catch {
    screenQuotaBlocked = true;
  }
  if (!screenQuotaBlocked) {
    throw new Error('FAIL: Screen quota was not enforced on insert!');
  }

  await db.query(`
    insert into public.devices (id, org_id, name, status)
    values ('${overQuotaDevice}', '${orgB}', 'Revoked Spare Screen', 'revoked');
  `);

  let reactivationBlocked = false;
  try {
    await db.query(`
      update public.devices set status = 'active' where id = '${overQuotaDevice}';
    `);
  } catch {
    reactivationBlocked = true;
  }
  if (!reactivationBlocked) {
    throw new Error('FAIL: Screen quota was not enforced on reactivation!');
  }
  console.log('✓ TEST 12: Screen quota blocks inserts and revoked-device reactivation.');

  const storageAsset1 = crypto.randomUUID();
  const storageAsset2 = crypto.randomUUID();
  await db.query(`
    insert into public.media_assets
      (id, org_id, type, title, mime_type, size_bytes)
    values
      ('${storageAsset1}', '${orgB}', 'image', 'Within Quota', 'image/png', 524288);
  `);

  let storageQuotaBlocked = false;
  try {
    await db.query(`
      insert into public.media_assets
        (id, org_id, type, title, mime_type, size_bytes)
      values
        ('${crypto.randomUUID()}', '${orgB}', 'image', 'Over Quota', 'image/png', 786432);
    `);
  } catch {
    storageQuotaBlocked = true;
  }
  if (!storageQuotaBlocked) {
    throw new Error('FAIL: Storage quota was not enforced on media insert!');
  }

  await db.query(`
    update public.media_assets set deleted_at = now() where id = '${storageAsset1}';
  `);
  await db.query(`
    insert into public.media_assets
      (id, org_id, type, title, mime_type, size_bytes)
    values
      ('${storageAsset2}', '${orgB}', 'image', 'Freed Storage', 'image/png', 524288);
  `);
  console.log('✓ TEST 13: Storage quota blocks overage and frees capacity after deletion.');

  // ==========================================================================
  // Step 10: Heartbeat synchronization and OTA release lookup
  // ==========================================================================
  console.log('\n--- Step 10: Heartbeat Sync & OTA Releases ---');

  await db.query(`
    update public.devices
    set last_seen_at = '2026-01-01T00:00:00Z', offline_alert_sent_at = null
    where id = '${deviceB1}';
  `);
  let heartbeat = await db.query(`
    select last_seen_at, last_heartbeat_at
    from public.devices
    where id = '${deviceB1}';
  `);
  if (
    new Date(heartbeat.rows[0].last_heartbeat_at).getTime() !==
    new Date(heartbeat.rows[0].last_seen_at).getTime()
  ) {
    throw new Error('FAIL: last_heartbeat_at did not follow last_seen_at!');
  }

  await db.query(`
    update public.devices
    set last_heartbeat_at = '2026-02-01T00:00:00Z'
    where id = '${deviceB1}';
  `);
  heartbeat = await db.query(`
    select last_seen_at, last_heartbeat_at
    from public.devices
    where id = '${deviceB1}';
  `);
  if (
    new Date(heartbeat.rows[0].last_seen_at).getTime() !==
    new Date(heartbeat.rows[0].last_heartbeat_at).getTime()
  ) {
    throw new Error('FAIL: last_seen_at did not follow last_heartbeat_at!');
  }
  console.log('✓ TEST 14: Heartbeat and last_seen columns stay synchronized.');

  await db.query(`
    insert into public.app_releases
      (platform, version_code, version_name, download_url, mandatory)
    values
      ('android', 101, '1.0.1', 'https://downloads.example.com/adscreen-101.apk', false),
      ('android', 102, '1.0.2', 'https://downloads.example.com/adscreen-102.apk', true),
      ('windows', 200, '2.0.0', 'https://downloads.example.com/adscreen-200.exe', false);
  `);

  const latestRelease = await db.query(`
    select version_code, version_name, mandatory
    from public.app_releases
    where platform = 'android' and version_code > 101
    order by version_code desc
    limit 1;
  `);
  if (
    latestRelease.rows.length !== 1 ||
    latestRelease.rows[0].version_code !== 102 ||
    latestRelease.rows[0].mandatory !== true
  ) {
    throw new Error('FAIL: Latest Android OTA release was not resolved correctly!');
  }

  let releaseReadBlocked = false;
  await asUser(userOwnerA, 'authenticated', async () => {
    try {
      const rows = await db.query('select count(*) as count from public.app_releases;');
      releaseReadBlocked = parseInt(rows.rows[0].count, 10) === 0;
    } catch {
      releaseReadBlocked = true;
    }
  });
  if (!releaseReadBlocked) {
    throw new Error('FAIL: Authenticated client role could read app_releases!');
  }
  console.log('✓ TEST 15: OTA lookup returns the latest release and is service-role only.');

  // ==========================================================================
  // Step 11: v1.6.1 live enrollment, proof-of-play and uptime aggregation
  // ==========================================================================
  console.log('\n--- Step 11: v1.6.1 Live State & Analytics ---');

  const onlineDevice = crypto.randomUUID();
  const revokedDevice = crypto.randomUUID();

  await db.exec(`
    insert into public.devices (id, org_id, name, status, group_id)
    values
      ('${onlineDevice}', '${orgA}', 'Online Screen', 'online', '${groupA}'),
      ('${revokedDevice}', '${orgA}', 'Revoked Screen', 'revoked', '${groupA}');
  `);

  const onlineManifest = await db.query(`
    select public.resolve_device_manifest('${onlineDevice}') as manifest;
  `);
  if (onlineManifest.rows[0].manifest?.error) {
    throw new Error('FAIL: RESOLVER rejected an online (enrolled) device!');
  }
  console.log('✓ TEST 16: Manifest resolver accepts online devices.');

  await db.exec(`
    insert into public.playback_logs
      (org_id, device_id, media_id, idempotency_key, event_id, started_at, ended_at,
       duration_ms, actual_play_ms, completed, media_title, media_type)
    values
      ('${orgA}', '${deviceA1}', '${media1}', 'v161-active-1', 'v161-active-1',
       '2026-11-30T00:00:00Z', '2026-11-30T00:00:10Z', 10000, 10000, true,
       'Image Slide 1', 'image'),
      ('${orgA}', '${onlineDevice}', '${media2}', 'v161-online-1', 'v161-online-1',
       '2026-11-30T00:00:10Z', '2026-11-30T00:00:25Z', 15000, 15000, true,
       'Promo Video', 'video'),
      ('${orgA}', '${revokedDevice}', '${media1}', 'v161-revoked-1', 'v161-revoked-1',
       '2026-11-30T00:00:30Z', '2026-11-30T00:00:40Z', 10000, 10000, true,
       'Image Slide 1', 'image');
  `);

  const aggregate = await db.query(`
    select public.proof_of_play_aggregate('2026-11-29T00:00:00Z', '${orgA}', null) as aggregate;
  `);
  const agg = aggregate.rows[0].aggregate;
  if (Number(agg.verified_plays) !== 2) {
    throw new Error(`FAIL: expected 2 verified plays (active+online), got ${agg.verified_plays}`);
  }
  const countedDevices = new Set((agg.per_device || []).map((row) => row.device_id));
  if (!countedDevices.has(deviceA1) || !countedDevices.has(onlineDevice)) {
    throw new Error('FAIL: online or active device was excluded from playback aggregate.');
  }
  if (countedDevices.has(revokedDevice)) {
    throw new Error('FAIL: revoked device was included in playback aggregate.');
  }
  console.log('✓ TEST 17: Proof-of-play aggregate counts active + online devices only.');

  await db.exec(`
    insert into public.device_sessions
      (device_id, org_id, started_at, last_ping_at, ended_at, status,
       duration_seconds, event_type)
    values
      ('${deviceA1}', '${orgA}', '2026-11-30T00:00:00Z', '2026-11-30T00:01:00Z',
       '2026-11-30T00:01:00Z', 'offline', 60, 'heartbeat'),
      ('${onlineDevice}', '${orgA}', '2026-11-30T00:00:00Z', '2026-11-30T00:01:00Z',
       '2026-11-30T00:01:00Z', 'offline', 60, 'wifi_connected'),
      ('${revokedDevice}', '${orgA}', '2026-11-30T00:00:00Z', '2026-11-30T00:01:00Z',
       '2026-11-30T00:01:00Z', 'offline', 60, 'heartbeat');
  `);

  const sessionSummary = await db.query(`
    select public.device_session_summary(
      '2026-11-29T00:00:00Z', '2026-11-30T00:02:00Z', '${orgA}', null
    ) as summary;
  `);
  const summary = sessionSummary.rows[0].summary || [];
  const uptimeMs = summary.reduce((total, row) => total + Number(row.uptime_ms || 0), 0);
  if (uptimeMs !== 120000) {
    throw new Error(`FAIL: expected 120000 ms uptime for active+online devices, got ${uptimeMs}`);
  }
  if (summary.some((row) => row.device_id === revokedDevice)) {
    throw new Error('FAIL: revoked device was included in session uptime.');
  }
  const onlineSession = summary.find((row) => row.device_id === onlineDevice);
  if (onlineSession?.sessions?.[0]?.event_type !== 'wifi_connected') {
    throw new Error('FAIL: session event_type was not preserved in the summary RPC.');
  }
  console.log('✓ TEST 18: Uptime sessions include active + online devices and preserve event_type.');

  console.log('\n======================================================');
  console.log('ALL PHASE 1 DATABASE, RLS, IDOR & RESOLVER TESTS PASSED (21/21)');
  console.log('======================================================\n');
}

runTestSuite().catch(err => {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exit(1);
});
