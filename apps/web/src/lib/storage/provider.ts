import { createHash, createHmac, randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Object storage abstraction for media uploads and playback URLs.
 *
 * Supabase Storage remains the zero-config default. When `S3_BUCKET` is set,
 * the S3-compatible provider is used instead so deployments can run on the
 * Cloudflare R2 or Backblaze B2 free tiers without any schema changes.
 *
 * Supported environment variables:
 *   S3_ENDPOINT          e.g. https://<account>.r2.cloudflarestorage.com
 *   S3_BUCKET            bucket name (activates S3 mode)
 *   S3_ACCESS_KEY_ID
 *   S3_SECRET_ACCESS_KEY
 *   S3_PUBLIC_BASE_URL   public bucket/domain root for non-expiring URLs
 *   S3_REGION            optional; defaults to `auto` for R2 and is derived
 *                        automatically for Backblaze B2 / AWS endpoints.
 *
 * Requests are signed with AWS Signature Version 4 using Node's crypto module,
 * so no additional SDK dependency is required.
 */

export type StorageProviderName = "supabase" | "s3";

export interface StorageUploadResult {
  uploadUrl: string;
  storagePath: string;
  provider: StorageProviderName;
}

export interface StorageProvider {
  readonly name: StorageProviderName;
  createSignedUploadUrl(orgId: string, filename: string): Promise<StorageUploadResult>;
  uploadBytes(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  getSignedDownloadUrl(path: string, expiresInSeconds?: number): Promise<string>;
  getPublicDownloadUrl(path: string): string | null;
  deleteFile(path: string): Promise<void>;
}

function env(name: string): string {
  return (process.env[name] || "").trim();
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function buildStoragePath(orgId: string, filename: string): string {
  const uniqueName = `${Date.now()}-${randomUUID().slice(0, 8)}-${sanitizeFilename(filename)}`;
  return `${orgId}/${uniqueName}`;
}

/** RFC 3986 encoding as required by AWS Signature Version 4. */
function rfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeS3Path(path: string): string {
  return path
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => rfc3986(segment))
    .join("/");
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value, "utf8").digest();
}

function deriveS3Region(endpoint: string): string {
  try {
    const host = new URL(endpoint).hostname.toLowerCase();
    if (host.endsWith(".r2.cloudflarestorage.com")) return "auto";
    const b2 = host.match(/^s3[.-]([a-z0-9-]+)\.backblazeb2\.com$/);
    if (b2?.[1]) return b2[1];
    const aws = host.match(/^s3[.-]([a-z0-9-]+)\.amazonaws\.com$/);
    if (aws?.[1] && aws[1] !== "amazonaws") return aws[1];
  } catch {
    // Fall through to the generic region below; constructor validates the URL.
  }
  return "us-east-1";
}

export class SupabaseStorageProvider implements StorageProvider {
  readonly name = "supabase" as const;
  private bucketName = "media";

  async createSignedUploadUrl(orgId: string, filename: string): Promise<StorageUploadResult> {
    const supabase = createAdminClient();
    const storagePath = buildStoragePath(orgId, filename);

    const { data, error } = await supabase.storage
      .from(this.bucketName)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      throw new Error(`Failed to generate signed upload URL: ${error?.message || "Unknown error"}`);
    }

    return {
      uploadUrl: data.signedUrl,
      storagePath,
      provider: "supabase",
    };
  }

  async uploadBytes(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const supabase = createAdminClient();
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    const { error } = await supabase.storage
      .from(this.bucketName)
      .upload(
        path,
        new Blob([buffer], { type: contentType }),
        { contentType, upsert: true, cacheControl: "300" }
      );

    if (error) {
      throw new Error(`Failed to upload snapshot: ${error.message}`);
    }
  }

  async getSignedDownloadUrl(path: string, expiresInSeconds: number = 3600): Promise<string> {
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage
      .from(this.bucketName)
      .createSignedUrl(path, expiresInSeconds);

    if (error || !data) {
      throw new Error(`Failed to generate signed download URL: ${error?.message || "Unknown error"}`);
    }

    return data.signedUrl;
  }

  /**
   * The Supabase media bucket is private. There is deliberately no public
   * object URL; callers must use getSignedDownloadUrl() instead.
   */
  getPublicDownloadUrl(_path: string): string | null {
    return null;
  }

  async deleteFile(path: string): Promise<void> {
    const supabase = createAdminClient();
    const { error } = await supabase.storage
      .from(this.bucketName)
      .remove([path]);

    if (error) {
      throw new Error(`Failed to delete storage asset: ${error.message}`);
    }
  }
}

export class S3StorageProvider implements StorageProvider {
  readonly name = "s3" as const;

  private readonly endpoint: string;
  private readonly bucket: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly region: string;
  private readonly publicBaseUrl: string | null;

  constructor() {
    const endpoint = env("S3_ENDPOINT");
    this.bucket = env("S3_BUCKET");
    this.accessKeyId = env("S3_ACCESS_KEY_ID");
    this.secretAccessKey = env("S3_SECRET_ACCESS_KEY");

    if (!endpoint || !this.bucket || !this.accessKeyId || !this.secretAccessKey) {
      throw new Error(
        "S3 storage requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY."
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(endpoint);
    } catch {
      throw new Error("S3_ENDPOINT must be a valid https:// URL.");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("S3_ENDPOINT must use http:// or https://.");
    }
    this.endpoint = `${parsed.protocol}//${parsed.host}`;
    this.region = env("S3_REGION") || deriveS3Region(endpoint);

    const publicBase = env("S3_PUBLIC_BASE_URL").replace(/\/+$/, "");
    this.publicBaseUrl = publicBase || null;
  }

  private presign(
    method: "GET" | "PUT" | "DELETE",
    storagePath: string,
    expiresInSeconds: number
  ): string {
    const expires = Math.max(
      1,
      Math.min(Math.floor(expiresInSeconds), 604800)
    );
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const canonicalUri = `/${rfc3986(this.bucket)}/${encodeS3Path(storagePath)}`;
    const host = new URL(this.endpoint).host;

    const queryEntries: Array<[string, string]> = [
      ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
      ["X-Amz-Credential", `${this.accessKeyId}/${credentialScope}`],
      ["X-Amz-Date", amzDate],
      ["X-Amz-Expires", String(expires)],
      ["X-Amz-SignedHeaders", "host"],
    ];
    const canonicalQuery = queryEntries
      .map(([key, value]) => `${rfc3986(key)}=${rfc3986(value)}`)
      .sort()
      .join("&");

    const canonicalHeaders = `host:${host}\n`;
    const signedHeaders = "host";
    const payloadHash = "UNSIGNED-PAYLOAD";
    const canonicalRequest = `${method}\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
    const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${sha256Hex(canonicalRequest)}`;

    const signingKey = hmac(
      hmac(hmac(hmac(`AWS4${this.secretAccessKey}`, dateStamp), this.region), "s3"),
      "aws4_request"
    );
    const signature = hmac(signingKey, stringToSign).toString("hex");

    return `${this.endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }

  async createSignedUploadUrl(orgId: string, filename: string): Promise<StorageUploadResult> {
    const storagePath = buildStoragePath(orgId, filename);
    return {
      uploadUrl: this.presign("PUT", storagePath, 3600),
      storagePath,
      provider: "s3",
    };
  }

  async uploadBytes(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const response = await fetch(this.presign("PUT", path, 300), {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: Buffer.from(bytes),
    });
    if (!response.ok) {
      throw new Error(`Failed to upload snapshot (HTTP ${response.status}).`);
    }
  }

  async getSignedDownloadUrl(path: string, expiresInSeconds: number = 3600): Promise<string> {
    // A configured public bucket URL never expires and is ideal for cached
    // manifests. Fall back to a presigned URL (7 days maximum) otherwise.
    const publicUrl = this.getPublicDownloadUrl(path);
    if (publicUrl) return publicUrl;
    return this.presign("GET", path, expiresInSeconds);
  }

  getPublicDownloadUrl(path: string): string | null {
    if (!this.publicBaseUrl || !path) return null;
    return `${this.publicBaseUrl}/${encodeS3Path(path)}`;
  }

  async deleteFile(path: string): Promise<void> {
    const response = await fetch(this.presign("DELETE", path, 300), {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`Failed to delete S3 storage asset (HTTP ${response.status}).`);
    }
  }
}

export function isS3StorageEnabled(): boolean {
  return env("S3_BUCKET").length > 0;
}

let cachedProvider: StorageProvider | null = null;
let cachedProviderKey = "";

/**
 * Returns the active storage provider. S3 is active only when `S3_BUCKET` is
 * configured; otherwise every upload/download silently uses Supabase Storage.
 */
export function getStorageProvider(): StorageProvider {
  const key = [
    env("S3_BUCKET"),
    env("S3_ENDPOINT"),
    env("S3_ACCESS_KEY_ID"),
    env("S3_SECRET_ACCESS_KEY"),
    env("S3_PUBLIC_BASE_URL"),
    env("S3_REGION"),
  ].join("|");

  if (cachedProvider && cachedProviderKey === key) return cachedProvider;

  cachedProvider = isS3StorageEnabled()
    ? new S3StorageProvider()
    : new SupabaseStorageProvider();
  cachedProviderKey = key;
  return cachedProvider;
}

/**
 * Backwards-compatible lazy alias. Always resolves against the current
 * environment so tests can switch between Supabase and S3.
 */
export const defaultStorageProvider: StorageProvider = {
  get name() {
    return getStorageProvider().name;
  },
  createSignedUploadUrl: (orgId, filename) =>
    getStorageProvider().createSignedUploadUrl(orgId, filename),
  uploadBytes: (path, bytes, contentType) =>
    getStorageProvider().uploadBytes(path, bytes, contentType),
  getSignedDownloadUrl: (path, expiresInSeconds) =>
    getStorageProvider().getSignedDownloadUrl(path, expiresInSeconds),
  getPublicDownloadUrl: (path) => getStorageProvider().getPublicDownloadUrl(path),
  deleteFile: (path) => getStorageProvider().deleteFile(path),
};
