import assert from "node:assert";
import {
  validateFileSize,
  validateMimeType,
  verifyMagicBytes,
  validateSignageUrl,
  validateInstagramUrl,
} from "../src/lib/media/validation.ts";

console.log("--- Running Media Validation & Safety Unit Tests ---");

// 1. File Size Validation
assert.strictEqual(validateFileSize(1024).valid, true, "1KB should be valid");
assert.strictEqual(validateFileSize(30 * 1024 * 1024).valid, true, "30MB should be valid");
assert.strictEqual(validateFileSize(30 * 1024 * 1024 + 1).valid, false, "30MB + 1 byte should fail");
assert.strictEqual(validateFileSize(52428800).valid, false, "50MB should now fail (30MB cap)");
assert.strictEqual(validateFileSize(0).valid, false, "0 bytes should fail");
assert.ok(
  String(validateFileSize(30 * 1024 * 1024 + 1).error || "").includes("compressed 1080p MP4"),
  "Oversized upload error should recommend compressed 1080p MP4"
);
console.log("✓ File size limits verified (30MB cap enforced with compression advice).");

// 2. MIME Type Validation
assert.strictEqual(validateMimeType("video/mp4").valid, true);
assert.strictEqual(validateMimeType("video/webm").valid, true);
assert.strictEqual(validateMimeType("image/jpeg").valid, true);
assert.strictEqual(validateMimeType("image/png").valid, true);
assert.strictEqual(validateMimeType("image/webp").valid, true);
assert.strictEqual(validateMimeType("image/svg+xml").valid, false, "Unsanitized SVG must be rejected");
assert.strictEqual(validateMimeType("application/x-msdownload").valid, false, "EXE must be rejected");
console.log("✓ MIME whitelist verified (SVG & binaries blocked).");

// 3. Magic Bytes Verification
const pngBuffer = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
assert.strictEqual(verifyMagicBytes(pngBuffer, "image/png"), true);
assert.strictEqual(verifyMagicBytes(pngBuffer, "image/jpeg"), false);

const jpegBuffer = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
assert.strictEqual(verifyMagicBytes(jpegBuffer, "image/jpeg"), true);

const mp4Buffer = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
assert.strictEqual(verifyMagicBytes(mp4Buffer, "video/mp4"), true);
console.log("✓ Magic byte spoofing detection verified.");

// 4. SSRF & URL Safety Validation
assert.strictEqual(validateSignageUrl("https://example.com/menu").valid, true);
assert.strictEqual(validateSignageUrl("http://example.com/menu", false).valid, false, "Insecure HTTP blocked by default");
assert.strictEqual(validateSignageUrl("http://example.com/menu", true).valid, true, "HTTP allowed with admin override");

// Block malicious schemes
assert.strictEqual(validateSignageUrl("javascript:alert(1)").valid, false);
assert.strictEqual(validateSignageUrl("data:text/html,<h1>bad</h1>").valid, false);
assert.strictEqual(validateSignageUrl("file:///etc/passwd").valid, false);
assert.strictEqual(validateSignageUrl("intent://#Intent;action=android.intent.action.VIEW;end").valid, false);

// Block SSRF / Private IPs
assert.strictEqual(validateSignageUrl("https://localhost:8080").valid, false);
assert.strictEqual(validateSignageUrl("https://127.0.0.1:3000").valid, false);
assert.strictEqual(validateSignageUrl("https://192.168.1.1").valid, false);
assert.strictEqual(validateSignageUrl("https://10.0.0.1").valid, false);
assert.strictEqual(validateSignageUrl("https://169.254.169.254/latest/meta-data").valid, false, "AWS metadata endpoint blocked");
console.log("✓ SSRF & dangerous URL scheme defense verified.");

// 5. Instagram Validation
assert.strictEqual(validateInstagramUrl("https://www.instagram.com/p/C_abc123/").valid, true);
assert.strictEqual(validateInstagramUrl("https://instagram.com/reel/C_xyz456/").valid, true);
assert.strictEqual(validateInstagramUrl("https://www.instagram.com/explore/").valid, false);
assert.strictEqual(validateInstagramUrl("https://evil-instagram.com/p/abc").valid, false);
console.log("✓ Instagram embed validation verified.");

console.log("\n=================================================");
console.log("ALL MEDIA VALIDATION TESTS PASSED");
console.log("=================================================\n");
