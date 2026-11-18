export const DEFAULT_MAX_UPLOAD_BYTES = 30 * 1024 * 1024; // 30 MB

export const ALLOWED_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export function validateFileSize(sizeBytes: number, maxBytes: number = DEFAULT_MAX_UPLOAD_BYTES): { valid: boolean; error?: string } {
  if (sizeBytes <= 0) {
    return { valid: false, error: "File cannot be empty." };
  }
  if (sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File exceeds maximum allowed size of ${maxMb} MB. For larger videos, export a compressed 1080p MP4 (H.264/AAC) and try again.`,
    };
  }
  return { valid: true };
}

export function validateMimeType(mime: string): { valid: boolean; error?: string } {
  if (!ALLOWED_MIME_TYPES.includes(mime.toLowerCase() as AllowedMimeType)) {
    return {
      valid: false,
      error: `Unsupported file format '${mime}'. Allowed formats: MP4, WebM, JPEG, PNG, WebP.`,
    };
  }
  return { valid: true };
}

/**
 * Validates magic bytes of an uploaded buffer to prevent extension spoofing.
 */
export function verifyMagicBytes(buffer: Uint8Array, reportedMime: string): boolean {
  if (buffer.length < 8) return false;

  const hex = Array.from(buffer.slice(0, 12))
    .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
    .join(" ");

  // JPEG: FF D8 FF
  if (reportedMime === "image/jpeg" || reportedMime === "image/jpg") {
    return hex.startsWith("FF D8 FF");
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (reportedMime === "image/png") {
    return hex.startsWith("89 50 4E 47 0D 0A 1A 0A");
  }

  // WebP: RIFF .... WEBP
  if (reportedMime === "image/webp") {
    return (
      buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
      buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
    );
  }

  // MP4: .... ftyp
  if (reportedMime === "video/mp4") {
    return (
      buffer[4] === 0x66 && buffer[5] === 0x74 && buffer[6] === 0x79 && buffer[7] === 0x70
    );
  }

  // WebM: 1A 45 DF A3 (EBML Header)
  if (reportedMime === "video/webm") {
    return (
      buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3
    );
  }

  return false;
}

/**
 * Validates external web URLs for digital signage embedding.
 * Prevents SSRF, private network probing, and malicious schemes.
 */
export function validateSignageUrl(urlString: string, allowHttp: boolean = false): { valid: boolean; error?: string; url?: string } {
  const trimmed = urlString.trim();

  // Explicitly blocked schemes
  const blockedSchemes = ["javascript:", "data:", "file:", "intent:", "vbscript:", "blob:"];
  const lower = trimmed.toLowerCase();
  for (const scheme of blockedSchemes) {
    if (lower.startsWith(scheme)) {
      return { valid: false, error: `Security violation: URL scheme '${scheme}' is strictly prohibited.` };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Invalid URL syntax. Please enter a fully qualified URL." };
  }

  if (parsed.protocol !== "https:") {
    if (parsed.protocol === "http:") {
      if (!allowHttp) {
        return {
          valid: false,
          error: "Insecure HTTP is disabled by default. Please use HTTPS or enable HTTP override in Settings.",
        };
      }
    } else {
      return { valid: false, error: "Only HTTPS protocols are permitted." };
    }
  }

  const hostname = parsed.hostname.toLowerCase();

  // SSRF & Private Network Blocklist
  const isPrivateHost =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.startsWith("10.") ||
    hostname.startsWith("192.168.") ||
    hostname.startsWith("169.254.") ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname);

  if (isPrivateHost) {
    return { valid: false, error: "Security restriction: Private and loopback IP addresses cannot be embedded." };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validates public Instagram post or reel URLs.
 */
export function validateInstagramUrl(urlStr: string): { valid: boolean; error?: string; cleanUrl?: string } {
  const check = validateSignageUrl(urlStr, false);
  if (!check.valid || !check.url) return check;

  const regex = /^https:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/([A-Za-z0-9_-]+)\/?/i;
  const match = check.url.match(regex);

  if (!match) {
    return {
      valid: false,
      error: "Invalid Instagram link. URL must be a public post or reel (e.g., https://www.instagram.com/p/ABC123/)",
    };
  }

  return { valid: true, cleanUrl: `https://www.instagram.com/${match[2]}/${match[3]}/` };
}
