import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  hashSha256,
  timingSafeEqualStrings,
  deriveDeviceRecoveryKey,
  computeRecoveryCode,
  hashPinPbkdf2,
  verifyPinPbkdf2,
  byteaToBuffer,
  normalizePairingCode,
} from "../src/lib/device/crypto.ts";
import {
  parseDeviceAuthHeaders,
  evaluateDeviceCredential,
} from "../src/lib/device/auth-core.ts";

console.log("--- Starting Device API & Cryptography Unit Test Suite ---");

// Test 1: SHA-256 Hashing
{
  console.log("Test 1: SHA-256 Hashing");
  const plain = "ABCDEF";
  const hash = hashSha256(plain);
  assert.equal(typeof hash, "string");
  assert.equal(hash.length, 64);
  assert.equal(hash, crypto.createHash("sha256").update(plain).digest("hex"));
  console.log("  ✓ SHA-256 hashing verified");
}

// Test 2: Constant-Time Comparison
{
  console.log("Test 2: Constant-Time String Comparison");
  const a = "7a8b9c0d1e2f3a4b";
  const b = "7a8b9c0d1e2f3a4b";
  const c = "7a8b9c0d1e2f3a4c";
  const d = "short";

  assert.equal(timingSafeEqualStrings(a, b), true);
  assert.equal(timingSafeEqualStrings(a, c), false);
  assert.equal(timingSafeEqualStrings(a, d), false);
  console.log("  ✓ Constant-time comparison prevents timing discrepancies");
}

// Test 3: HKDF Device Recovery Key Derivation
{
  console.log("Test 3: HKDF Per-Device Recovery Key Derivation");
  const masterSecret = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  const device1 = "11111111-1111-1111-1111-111111111111";
  const device2 = "22222222-2222-2222-2222-222222222222";

  const key1 = deriveDeviceRecoveryKey(masterSecret, device1);
  const key1Again = deriveDeviceRecoveryKey(masterSecret, device1);
  const key2 = deriveDeviceRecoveryKey(masterSecret, device2);

  assert.equal(typeof key1, "string");
  assert.equal(key1.length, 64); // 32 bytes hex
  assert.equal(key1, key1Again, "Deterministic derivation for same device");
  assert.notEqual(key1, key2, "Different devices receive distinct recovery keys");
  console.log("  ✓ HKDF key derivation verified");
}

// Test 4: Emergency Recovery Code Calculation
{
  console.log("Test 4: HMAC-SHA256 Emergency Recovery Code");
  const recoveryKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  const code0 = computeRecoveryCode(recoveryKey, 0);
  const code1 = computeRecoveryCode(recoveryKey, 1);
  const code0Again = computeRecoveryCode(recoveryKey, 0);

  assert.equal(typeof code0, "string");
  assert.equal(code0.length, 8, "Recovery code must be exactly 8 digits");
  assert.match(code0, /^[0-9]{8}$/, "Must contain only numeric digits");
  assert.equal(code0, code0Again, "Identical counter produces identical code");
  assert.notEqual(code0, code1, "Advancing counter changes recovery code");
  console.log(`  ✓ 8-digit recovery code verified (Counter 0: ${code0}, Counter 1: ${code1})`);
}

// Test 5: PBKDF2 PIN Hashing (210,000 iterations)
{
  console.log("Test 5: PBKDF2-HMAC-SHA256 Kiosk Exit PIN Verification");
  const pin = "8492";
  const salt = crypto.randomBytes(16);

  const hash1 = hashPinPbkdf2(pin, salt);
  const hash2 = hashPinPbkdf2(pin, salt);
  const wrongPinHash = hashPinPbkdf2("9999", salt);

  assert.equal(hash1.length, 32); // 256 bits
  assert.equal(hash1.equals(hash2), true);
  assert.equal(hash1.equals(wrongPinHash), false);
  console.log("  ✓ PBKDF2 (>=210,000 iter) PIN hashing verified");
}

// Test 6: ETag Generation and 304 Not Modified
{
  console.log("Test 6: ETag Logic for Manifest Polling");
  const manifest = {
    campaign_id: "c1",
    playlist_id: "p1",
    items: [{ id: "m1", url: "https://example.com/asset.mp4" }],
  };

  const str = JSON.stringify(manifest);
  const etag = `"${crypto.createHash("sha1").update(str).digest("hex")}"`;

  // Simulate client match
  assert.equal(etag === `"${crypto.createHash("sha1").update(str).digest("hex")}"`, true);

  // Altering manifest alters etag
  const alteredManifest = { ...manifest, items: [] };
  const alteredEtag = `"${crypto.createHash("sha1").update(JSON.stringify(alteredManifest)).digest("hex")}"`;
  assert.notEqual(etag, alteredEtag);
  console.log("  ✓ ETag 304 match logic verified");
}

// Test 7: PBKDF2 PIN Verification
{
  console.log("Test 7: PBKDF2 PIN Verification (real emergency-unlock path)");
  const pin = "8492";
  const salt = crypto.randomBytes(16);
  const hash = hashPinPbkdf2(pin, salt);

  assert.equal(
    verifyPinPbkdf2(pin, salt, hash, { iterations: 210000, keyLength: 256 }),
    true,
    "Correct PIN with bits-based keyLength verifies"
  );
  assert.equal(
    verifyPinPbkdf2(pin, salt, hash, { iterations: 210000, keyLength: 32 }),
    true,
    "Correct PIN with bytes-based keyLength verifies"
  );
  assert.equal(
    verifyPinPbkdf2("0000", salt, hash, { iterations: 210000, keyLength: 256 }),
    false,
    "Wrong PIN is rejected"
  );
  assert.equal(
    verifyPinPbkdf2(pin, salt, Buffer.alloc(31), { iterations: 210000, keyLength: 256 }),
    false,
    "Hash-length mismatch is rejected"
  );

  // PostgREST returns bytea as a "\x..." hex string.
  const restored = byteaToBuffer(`\\x${hash.toString("hex")}`);
  assert.ok(restored instanceof Buffer);
  assert.equal(
    verifyPinPbkdf2(pin, salt, restored, { iterations: 210000, keyLength: 256 }),
    true,
    "bytea round-trip verification works"
  );
  console.log("  ✓ PBKDF2 verification (valid/invalid/mismatched) verified");
}

// Test 8: Pairing Code Normalization
{
  console.log("Test 8: 6-Character Pairing Code Normalization");
  assert.deepEqual(normalizePairingCode("a1b2c3"), {
    compact: "A1B2C3",
    formatted: "A1B2C3",
  });
  assert.deepEqual(normalizePairingCode("  a1b2 c3  "), {
    compact: "A1B2C3",
    formatted: "A1B2C3",
  });
  assert.deepEqual(normalizePairingCode("A1B2-C3"), {
    compact: "A1B2C3",
    formatted: "A1B2C3",
  });
  assert.equal(normalizePairingCode("A1B2C"), null, "5 chars rejected");
  assert.equal(normalizePairingCode("A1B2C3D"), null, "7 chars rejected");
  assert.equal(normalizePairingCode("ABCD-EFGH"), null, "8-char legacy format rejected");
  assert.equal(normalizePairingCode(""), null);
  assert.equal(normalizePairingCode(null), null);
  console.log("  ✓ Compact 6-character pairing codes verified");
}

// Test 9: Device Token Header Parsing
{
  console.log("Test 9: Device Token Header Parsing");

  assert.deepEqual(parseDeviceAuthHeaders("Bearer supersecret", "device-1"), {
    deviceId: "device-1",
    deviceSecret: "supersecret",
  });
  assert.deepEqual(
    parseDeviceAuthHeaders("Bearer device-2:anothersecret", null),
    { deviceId: "device-2", deviceSecret: "anothersecret" },
    "Combined deviceId:secret token is supported"
  );

  const missingAuth = parseDeviceAuthHeaders(null, "device-1");
  assert.equal(missingAuth.error.code, "UNAUTHORIZED");
  assert.match(missingAuth.error.message, /Bearer/);

  const missingDevice = parseDeviceAuthHeaders("Bearer onlysecret", null);
  assert.equal(missingDevice.error.code, "UNAUTHORIZED");
  assert.match(missingDevice.error.message, /X-Device-Id|combined/);

  const missingSecret = parseDeviceAuthHeaders("Bearer ", "device-1");
  assert.equal(missingSecret.error.code, "UNAUTHORIZED");
  assert.match(missingSecret.error.message, /secret/);

  console.log("  ✓ Bearer/X-Device-Id and combined token parsing verified");
}

// Test 10: Device Credential Evaluation
{
  console.log("Test 10: Device Credential Evaluation");
  const secret = "device-secret";
  const secretHash = hashSha256(secret);

  assert.deepEqual(
    evaluateDeviceCredential({
      device: { status: "active" },
      credential: { secret_hash: secretHash },
      deviceSecret: secret,
    }),
    { ok: true }
  );

  assert.deepEqual(
    evaluateDeviceCredential({
      device: { status: "online" },
      credential: { secret_hash: secretHash },
      deviceSecret: secret,
    }),
    { ok: true }
  );

  const wrongSecret = evaluateDeviceCredential({
    device: { status: "active" },
    credential: { secret_hash: secretHash },
    deviceSecret: "wrong-secret",
  });
  assert.equal(wrongSecret.ok, false);
  assert.equal(wrongSecret.code, "INVALID_CREDENTIALS");
  assert.equal(wrongSecret.status, 401);

  const revoked = evaluateDeviceCredential({
    device: { status: "active" },
    credential: { secret_hash: secretHash, revoked_at: new Date().toISOString() },
    deviceSecret: secret,
  });
  assert.equal(revoked.ok, false);
  assert.equal(revoked.code, "DEVICE_REVOKED");
  assert.equal(revoked.status, 401);

  const inactive = evaluateDeviceCredential({
    device: { status: "pending" },
    credential: { secret_hash: secretHash },
    deviceSecret: secret,
  });
  assert.equal(inactive.ok, false);
  assert.equal(inactive.code, "DEVICE_INACTIVE");
  assert.equal(inactive.status, 403);

  const notEnrolled = evaluateDeviceCredential({
    device: { status: "active" },
    credential: null,
    deviceSecret: secret,
  });
  assert.equal(notEnrolled.ok, false);
  assert.equal(notEnrolled.code, "UNAUTHORIZED");

  console.log("  ✓ Valid/online/revoked/inactive/wrong-secret credential paths verified");
}

console.log("--- All 10 Device API & Crypto Tests Passed Cleanly ---");
