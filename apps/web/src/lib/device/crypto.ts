import crypto from "node:crypto";

/**
 * Computes SHA-256 hex hash of a string.
 */
export function hashSha256(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * Constant-time string comparison to prevent timing attacks.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Derives a per-device recovery key from master secret using HKDF.
 */
export function deriveDeviceRecoveryKey(masterSecretHex: string, deviceId: string): string {
  const masterKey = Buffer.from(
    masterSecretHex || "0000000000000000000000000000000000000000000000000000000000000000",
    "hex"
  );
  const derived = crypto.hkdfSync(
    "sha256",
    masterKey,
    Buffer.from(deviceId),
    Buffer.from("adscreen-recovery-key-v1"),
    32
  );
  return Buffer.from(derived).toString("hex");
}

/**
 * Computes an 8-digit emergency recovery code from recovery key and counter.
 * Algorithm: HMAC-SHA256(recoveryKeyBytes, counterBigEndian8Bytes) % 100,000,000
 */
export function computeRecoveryCode(recoveryKeyHex: string, counter: number | bigint): string {
  const keyBuf = Buffer.from(recoveryKeyHex, "hex");
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);

  const hmac = crypto.createHmac("sha256", keyBuf).update(counterBuf).digest();
  // Take last 4 bytes as unsigned 32-bit int, modulo 10^8
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const code = (binary % 100000000).toString().padStart(8, "0");
  return code;
}

/**
 * Derives PBKDF2-HMAC-SHA256 hash for device exit PIN.
 * 210,000 iterations, 32-byte key length.
 */
export function hashPinPbkdf2(pin: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(pin, salt, 210000, 32, "sha256");
}
