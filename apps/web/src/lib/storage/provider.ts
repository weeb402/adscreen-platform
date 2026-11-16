import { createAdminClient } from "@/lib/supabase/admin";

export interface StorageUploadResult {
  uploadUrl: string;
  storagePath: string;
}

export interface StorageProvider {
  createSignedUploadUrl(orgId: string, filename: string): Promise<StorageUploadResult>;
  getSignedDownloadUrl(path: string, expiresInSeconds?: number): Promise<string>;
  getPublicDownloadUrl(path: string): string | null;
  deleteFile(path: string): Promise<void>;
}

export class SupabaseStorageProvider implements StorageProvider {
  private bucketName = "media";

  async createSignedUploadUrl(orgId: string, filename: string): Promise<StorageUploadResult> {
    const supabase = createAdminClient();
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}-${sanitizedFilename}`;
    const storagePath = `${orgId}/${uniqueName}`;

    const { data, error } = await supabase.storage
      .from(this.bucketName)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      throw new Error(`Failed to generate signed upload URL: ${error?.message || "Unknown error"}`);
    }

    return {
      uploadUrl: data.signedUrl,
      storagePath,
    };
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
   * Returns a stable, non-expiring HTTPS URL for the public media bucket.
   * Android players persist media URLs with their cached manifest, so a URL
   * that never expires is preferable to a short-lived signed link.
   */
  getPublicDownloadUrl(path: string): string | null {
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
    if (!baseUrl || !path) return null;
    const encodedPath = path
      .split("/")
      .filter((segment) => segment.length > 0)
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    return `${baseUrl}/storage/v1/object/public/${this.bucketName}/${encodedPath}`;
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

// Default export uses Supabase Storage; can be swapped for Cloudflare R2 / S3 without schema changes
export const defaultStorageProvider: StorageProvider = new SupabaseStorageProvider();
