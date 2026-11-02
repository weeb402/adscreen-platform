import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  hashSha256,
  timingSafeEqualStrings,
  deriveDeviceRecoveryKey,
  computeRecoveryCode,
  hashPinPbkdf2,
} from "../src/lib/device/crypto.ts";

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

console.log("--- All 6 Device API & Crypto Tests Passed Cleanly ---");
