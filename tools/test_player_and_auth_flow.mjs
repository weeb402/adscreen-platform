import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createClient } = require("../apps/web/node_modules/@supabase/supabase-js");

// Load environment variables from apps/web/.env.local
const envPath = path.resolve("apps/web/.env.local");
const envContent = fs.readFileSync(envPath, "utf-8");
const env = {};
for (const line of envContent.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const idx = trimmed.indexOf("=");
  if (idx !== -1) {
    const k = trimmed.substring(0, idx).trim();
    const v = trimmed.substring(idx + 1).trim();
    env[k] = v;
  }
}

const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const BASE_URL = "http://localhost:3000";

const adminSupabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function hashSha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

let testOrgId = null;
let testDeviceId = null;
let testPairingCode = null;
let testDeviceToken = null;

async function runTests() {
  console.log("=================================================================");
  console.log("   ADSCREEN PLATFORM: AUTOMATED TEST SUITE (BUGS 1 & 2 + FLOW)   ");
  console.log("=================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = "") {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName} ${details ? "- " + details : ""}`);
      failed++;
    }
  }

  try {
    // -------------------------------------------------------------------------
    // TEST 1: BUG 1 VERIFICATION - Unpaired player receives 0 demo items (NO AUTOPLAY)
    // -------------------------------------------------------------------------
    console.log("--- TEST SUITE 1: Bug 1 - Unpaired Standee Player & Marketing Videos ---");
    const unauthRes = await fetch(`${BASE_URL}/api/v1/player/items`, {
      headers: { "Cache-Control": "no-cache" },
    });
    const unauthData = await unauthRes.json().catch(() => ({}));

    assert(
      unauthRes.status === 401,
      "Test 1.1: Unpaired client calling /api/v1/player/items returns HTTP 401 Unauthorized"
    );
    assert(
      unauthData.error === "UNPAIRED",
      "Test 1.2: Unpaired client receives error code 'UNPAIRED'"
    );
    assert(
      !unauthData.items || unauthData.items.length === 0,
      "Test 1.3: Unpaired client receives ZERO items (no marketing videos delivered)"
    );

    // Verify neither v1_standee.mp4 nor v2_tablet.mp4 are returned anywhere in payload
    const unauthString = JSON.stringify(unauthData);
    assert(
      !unauthString.includes("v1_standee.mp4") && !unauthString.includes("v2_tablet.mp4"),
      "Test 1.4: Zero marketing/demo videos in unpaired response"
    );

    // -------------------------------------------------------------------------
    // TEST 2: Standee Pairing - Invalid & Expired PIN Handling
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 2: Standee Pairing PIN Validation ---");
    const wrongPinRes = await fetch(`${BASE_URL}/api/v1/player/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: "000000" }),
    });
    const wrongPinData = await wrongPinRes.json().catch(() => ({}));

    assert(
      wrongPinRes.status === 404 || wrongPinRes.status === 400,
      "Test 2.1: Invalid PIN rejects with 404/400 status"
    );
    assert(
      wrongPinData.error === "INVALID_PIN",
      "Test 2.2: Invalid PIN returns error code 'INVALID_PIN'"
    );

    // -------------------------------------------------------------------------
    // TEST 3: Create Device & Valid Pairing Code Flow
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 3: Real Device Creation & Standby Pairing ---");
    // Ensure test organization exists
    const { data: orgs } = await adminSupabase.from("organizations").select("id, name").limit(1);
    testOrgId = orgs?.[0]?.id;

    if (!testOrgId) {
      const { data: newOrg } = await adminSupabase
        .from("organizations")
        .insert({ name: "Automated QA Test Org", slug: `test-org-${Date.now()}` })
        .select()
        .single();
      testOrgId = newOrg.id;
    }

    // Create a pending device
    const { data: newDev, error: devErr } = await adminSupabase
      .from("devices")
      .insert({
        org_id: testOrgId,
        name: `Automated QA Windows Standee (${Date.now()})`,
        os: "windows",
        status: "pending",
        kiosk_desired: true,
      })
      .select()
      .single();

    assert(!devErr && !!newDev, "Test 3.1: Device record created with status 'pending'");
    testDeviceId = newDev.id;

    // Generate 6-digit numeric pairing PIN
    testPairingCode = (100000 + Math.floor(Math.random() * 900000)).toString();
    const codeHash = hashSha256(testPairingCode);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { error: pairErr } = await adminSupabase.from("pairing_codes").insert({
      org_id: testOrgId,
      device_id: testDeviceId,
      code_hash: codeHash,
      expires_at: expiresAt,
    });

    assert(!pairErr, "Test 3.2: 6-digit pairing code stored securely with SHA-256 hash");

    // Standby device enters the PIN: call /api/v1/player/pair
    const pairRes = await fetch(`${BASE_URL}/api/v1/player/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: testPairingCode,
        deviceName: "Reception Standee Windows 11",
        platform: "windows",
        osVersion: "Windows 11 (Build 26100)",
        resolution: "1920x1080",
        appVersion: "1.0.0",
      }),
    });
    const pairData = await pairRes.json().catch(() => ({}));
    if (!pairRes.ok) console.log("pairRes failed with:", pairRes.status, pairData);

    assert(
      pairRes.status === 200 && pairData.success === true,
      "Test 3.3: Correct PIN pairs successfully with 200 OK"
    );
    assert(
      typeof pairData.deviceToken === "string" && pairData.deviceToken.length >= 32,
      "Test 3.4: Cryptographically secure device token returned"
    );
    testDeviceToken = pairData.deviceToken;

    // Verify pairing code is marked as used
    const { data: codeCheck } = await adminSupabase
      .from("pairing_codes")
      .select("used_at")
      .eq("device_id", testDeviceId)
      .single();

    assert(
      codeCheck && codeCheck.used_at !== null,
      "Test 3.5: Pairing code marked as single-use (used_at is not null)"
    );

    // Re-attempting pairing with the same code must fail
    const rePairRes = await fetch(`${BASE_URL}/api/v1/player/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: testPairingCode }),
    });
    const rePairData = await rePairRes.json().catch(() => ({}));

    assert(
      rePairRes.status === 400 && rePairData.error === "ALREADY_USED",
      "Test 3.6: Reusing pairing code rejected with 'ALREADY_USED'"
    );

    // -------------------------------------------------------------------------
    // TEST 4: Standby Heartbeat & Command Ack
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 4: Standby Heartbeat & Telemetry ---");
    const hbRes = await fetch(`${BASE_URL}/api/v1/player/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testDeviceToken}`,
        "X-Device-Id": testDeviceId,
      },
      body: JSON.stringify({
        kioskActive: true,
        appVersion: "1.0.0",
        currentItem: "Standby Idle",
      }),
    });
    const hbData = await hbRes.json().catch(() => ({}));

    assert(hbRes.status === 200 && hbData.success === true, "Test 4.1: Heartbeat accepted with 200 OK");

    // Check device last_seen_at updated in database
    const { data: devCheck } = await adminSupabase
      .from("devices")
      .select("last_seen_at, kiosk_active, status")
      .eq("id", testDeviceId)
      .single();

    assert(
      devCheck && devCheck.status === "active" && devCheck.kiosk_active === true,
      "Test 4.2: Device status is 'active' and kiosk_active is true"
    );

    // -------------------------------------------------------------------------
    // TEST 5: Content Manifest & Assigned Playback
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 5: Content Manifest for Paired Standby ---");
    const manifestRes = await fetch(`${BASE_URL}/api/v1/player/items`, {
      headers: {
        Authorization: `Bearer ${testDeviceToken}`,
        "X-Device-Id": testDeviceId,
      },
    });
    const manifestData = await manifestRes.json().catch(() => ({}));

    assert(manifestRes.status === 200, "Test 5.1: Paired device fetches manifest with 200 OK");
    assert(
      manifestData.mode === "idle" || manifestData.mode === "live",
      `Test 5.2: Manifest mode is valid (${manifestData.mode})`
    );
    assert(
      !JSON.stringify(manifestData).includes("v1_standee.mp4"),
      "Test 5.3: Fallback demo marketing videos are NOT present in paired response"
    );

    // -------------------------------------------------------------------------
    // TEST 6: Remote Command Delivery & Acknowledgment
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 6: Remote Command Dispatch & Player Ack ---");
    const { data: cmdRecord } = await adminSupabase
      .from("device_commands")
      .insert({
        org_id: testOrgId,
        device_id: testDeviceId,
        type: "enter_kiosk",
        payload: { lock: true },
        status: "pending",
      })
      .select()
      .single();

    assert(!!cmdRecord, "Test 6.1: Remote command 'enter_kiosk' inserted into queue");

    // Heartbeat polls commands
    const hbCmdRes = await fetch(`${BASE_URL}/api/v1/player/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testDeviceToken}`,
        "X-Device-Id": testDeviceId,
      },
      body: JSON.stringify({ kioskActive: false }),
    });
    const hbCmdData = await hbCmdRes.json().catch(() => ({}));

    assert(
      hbCmdData.commands && hbCmdData.commands.some((c) => c.id === cmdRecord.id),
      "Test 6.2: Heartbeat receives pending command"
    );

    // Acknowledge command
    const ackRes = await fetch(`${BASE_URL}/api/v1/player/commands/ack`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testDeviceToken}`,
        "X-Device-Id": testDeviceId,
      },
      body: JSON.stringify({
        commandId: cmdRecord.id,
        status: "succeeded",
      }),
    });
    const ackData = await ackRes.json().catch(() => ({}));

    assert(
      ackRes.status === 200 && ackData.status === "succeeded",
      "Test 6.3: Command acknowledgment reports 'succeeded'"
    );

    // -------------------------------------------------------------------------
    // TEST 7: Device Revocation & Cache Wipe Trigger
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 7: Device Revocation & Token Invalidation ---");
    const nowIso = new Date().toISOString();
    await adminSupabase
      .from("devices")
      .update({ status: "revoked" })
      .eq("id", testDeviceId);

    await adminSupabase
      .from("device_credentials")
      .update({ revoked_at: nowIso })
      .eq("device_id", testDeviceId);

    const revokedHbRes = await fetch(`${BASE_URL}/api/v1/player/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testDeviceToken}`,
        "X-Device-Id": testDeviceId,
      },
      body: JSON.stringify({ kioskActive: true }),
    });
    const revokedHbData = await revokedHbRes.json().catch(() => ({}));

    assert(
      revokedHbRes.status === 401 && revokedHbData.error === "DEVICE_REVOKED",
      "Test 7.1: Heartbeat on revoked device returns 401 DEVICE_REVOKED"
    );

    const revokedManifestRes = await fetch(`${BASE_URL}/api/v1/player/items`, {
      headers: {
        Authorization: `Bearer ${testDeviceToken}`,
        "X-Device-Id": testDeviceId,
      },
    });
    const revokedManifestData = await revokedManifestRes.json().catch(() => ({}));

    assert(
      revokedManifestRes.status === 401 && revokedManifestData.error === "DEVICE_REVOKED",
      "Test 7.2: Manifest request on revoked device returns 401 DEVICE_REVOKED"
    );

    // -------------------------------------------------------------------------
    // TEST 8: BUG 2 - Auth Callback & OTP Verification
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 8: Bug 2 - Supabase Email & Verification Callback ---");
    // Verify /auth/callback route handler responds properly to missing params
    const cbRes = await fetch(`${BASE_URL}/auth/callback`, {
      redirect: "manual",
    });
    // Missing code/token_hash should redirect to /login with error param
    assert(
      cbRes.status === 307 || cbRes.status === 302 || cbRes.status === 303,
      "Test 8.1: /auth/callback route exists and redirects invalid requests safely"
    );

    console.log("\n=================================================================");
    console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("=================================================================\n");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error("FATAL TEST EXCEPTION:", err);
    process.exit(1);
  } finally {
    // Cleanup test device
    if (testDeviceId) {
      await adminSupabase.from("devices").delete().eq("id", testDeviceId);
    }
  }
}

runTests();
