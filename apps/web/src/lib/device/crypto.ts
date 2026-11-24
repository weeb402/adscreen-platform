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
 * Loads the server-only recovery master secret. There is deliberately no
 * fallback: a missing/weak secret must fail closed instead of issuing
 * predictable device recovery keys.
 */
export function requireRecoveryMasterSecret(): string {
  const secret = (process.env.RECOVERY_MASTER_SECRET || "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(secret)) {
    throw new Error(
      "RECOVERY_MASTER_SECRET must be a 256-bit (64 hex character) server-only secret."
    );
  }
  return secret;
}

/**
 * Derives a per-device recovery key from master secret using HKDF.
 */
export function deriveDeviceRecoveryKey(masterSecretHex: string, deviceId: string): string {
  if (!/^[0-9a-fA-F]{64}$/.test(masterSecretHex || "")) {
    throw new Error("A valid 256-bit recovery master secret is required.");
  }
  const masterKey = Buffer.from(masterSecretHex, "hex");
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

/**
 * Converts a Postgres bytea value returned by PostgREST/supabase-js into a
 * Buffer. PostgREST returns bytea as a `\\xDEADBEEF` hex string; some drivers
 * return a Buffer/Uint8Array directly.
 */
export function byteaToBuffer(value: unknown): Buffer | null {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value !== "string") return null;

  if (value.startsWith("\\x")) {
    return Buffer.from(value.slice(2), "hex");
  }

  // Plain hex is the most common fallback representation.
  if (value.length > 0 && value.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(value)) {
    return Buffer.from(value, "hex");
  }

  return Buffer.from(value, "base64");
}

/**
 * Verifies a PIN against a PBKDF2-HMAC-SHA256 hash using the parameters
 * persisted in device_pin_policies.kdf_params.
 */
export function verifyPinPbkdf2(
  pin: string,
  salt: Buffer,
  expectedHash: Buffer,
  params?: { iterations?: number; keyLength?: number } | null
): boolean {
  const iterations =
    typeof params?.iterations === "number" && params.iterations > 0
      ? params.iterations
      : 210000;

  const rawKeyLength =
    typeof params?.keyLength === "number" && params.keyLength > 0
      ? params.keyLength
      : 256;

  // Supabase stores keyLength in bits (256); accept byte lengths too.
  const keyBytes = rawKeyLength > 64 ? Math.ceil(rawKeyLength / 8) : rawKeyLength;

  const derived = crypto.pbkdf2Sync(pin, salt, iterations, keyBytes, "sha256");

  if (derived.length !== expectedHash.length) return false;
  return crypto.timingSafeEqual(derived, expectedHash);
}

/**
 * Normalizes a 6-character pairing code. Accepts `A1B2C3` or accidental
 * whitespace/hyphen variants (case-insensitive) and returns the canonical
 * compact form. The Android kiosk player only accepts six uppercase
 * alphanumeric characters, so no hyphen is inserted.
 */
export function normalizePairingCode(
  input: string
): { formatted: string; compact: string } | null {
  if (typeof input !== "string") return null;

  const compact = input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

  if (!/^[A-Z0-9]{6}$/.test(compact)) return null;

  return {
    compact,
    formatted: compact,
  };
}
