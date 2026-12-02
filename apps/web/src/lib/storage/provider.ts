import { createHash, createHmac, randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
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
  createSignedUploadUrl(
    orgId: string,
    filename: string,
    contentType?: string
  ): Promise<StorageUploadResult>;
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

  async createSignedUploadUrl(
    orgId: string,
    filename: string,
    _contentType?: string
  ): Promise<StorageUploadResult> {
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

  private readonly bucket: string;
  private readonly region: string;
  private readonly publicBaseUrl: string | null;
  private readonly client: S3Client;

  constructor() {
    const r2AccountId = env("R2_ACCOUNT_ID");
    const r2Bucket = env("R2_BUCKET_NAME");
    const r2AccessKey = env("R2_ACCESS_KEY_ID");
    const r2SecretKey = env("R2_SECRET_ACCESS_KEY");
    const r2PublicUrl = env("R2_PUBLIC_URL").replace(/\/+$/, "");

    const endpoint =
      env("S3_ENDPOINT") ||
      (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : "");
    this.bucket = env("S3_BUCKET") || r2Bucket;
    const accessKeyId = env("S3_ACCESS_KEY_ID") || r2AccessKey;
    const secretAccessKey = env("S3_SECRET_ACCESS_KEY") || r2SecretKey;

    if (!endpoint || !this.bucket || !accessKeyId || !secretAccessKey) {
      throw new Error(
        "Object storage requires R2_ACCOUNT_ID/R2_BUCKET_NAME/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY or S3_* credentials."
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(endpoint);
    } catch {
      throw new Error("Storage endpoint must be a valid https:// URL.");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Storage endpoint must use http:// or https://.");
    }

    this.region = env("S3_REGION") || (r2Bucket ? "auto" : deriveS3Region(endpoint));
    const publicBase = (env("S3_PUBLIC_BASE_URL") || r2PublicUrl).replace(/\/+$/, "");
    this.publicBaseUrl = publicBase || null;

    this.client = new S3Client({
      region: this.region,
      endpoint: `${parsed.protocol}//${parsed.host}`,
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async createSignedUploadUrl(
    orgId: string,
    filename: string,
    contentType?: string
  ): Promise<StorageUploadResult> {
    const storagePath = buildStoragePath(orgId, filename);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: storagePath,
      ContentType: contentType || "application/octet-stream",
    });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 3600 });
    return { uploadUrl, storagePath, provider: "s3" };
  }

  async uploadBytes(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: path,
      Body: Buffer.from(bytes),
      ContentType: contentType,
    });
    await this.client.send(command);
  }

  async getSignedDownloadUrl(path: string, expiresInSeconds: number = 3600): Promise<string> {
    const publicUrl = this.getPublicDownloadUrl(path);
    if (publicUrl) return publicUrl;
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: path });
    return getSignedUrl(this.client, command, {
      expiresIn: Math.max(1, Math.min(Math.floor(expiresInSeconds), 604800)),
    });
  }

  getPublicDownloadUrl(path: string): string | null {
    if (!this.publicBaseUrl || !path) return null;
    return `${this.publicBaseUrl}/${encodeS3Path(path)}`;
  }

  async deleteFile(path: string): Promise<void> {
    const command = new DeleteObjectCommand({ Bucket: this.bucket, Key: path });
    await this.client.send(command);
  }
}

export function isR2StorageEnabled(): boolean {
  return env("R2_BUCKET_NAME").length > 0;
}

export function isS3StorageEnabled(): boolean {
  return env("S3_BUCKET").length > 0 || isR2StorageEnabled();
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
    env("R2_ACCOUNT_ID"),
    env("R2_BUCKET_NAME"),
    env("R2_ACCESS_KEY_ID"),
    env("R2_SECRET_ACCESS_KEY"),
    env("R2_PUBLIC_URL"),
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
  createSignedUploadUrl: (orgId, filename, contentType) =>
    getStorageProvider().createSignedUploadUrl(orgId, filename, contentType),
  uploadBytes: (path, bytes, contentType) =>
    getStorageProvider().uploadBytes(path, bytes, contentType),
  getSignedDownloadUrl: (path, expiresInSeconds) =>
    getStorageProvider().getSignedDownloadUrl(path, expiresInSeconds),
  getPublicDownloadUrl: (path) => getStorageProvider().getPublicDownloadUrl(path),
  deleteFile: (path) => getStorageProvider().deleteFile(path),
};
