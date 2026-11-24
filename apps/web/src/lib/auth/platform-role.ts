/**
 * Server-controlled identity fields.
 *
 * Supabase `app_metadata` can only be written with the service role. Anything
 * under `user_metadata` is self-service and must never grant platform access.
 */
export type PlatformRole = "super_admin" | "admin" | "client" | string;

type MetadataLike = Record<string, unknown> | null | undefined;

export type RoleMetadataUser = {
  app_metadata?: MetadataLike;
  user_metadata?: MetadataLike;
} | null | undefined;

const PLATFORM_ADMIN_ROLES = new Set(["super_admin", "admin"]);

function readMetadataValue(
  user: RoleMetadataUser,
  keys: string[]
): string | null {
  if (!user) return null;
  for (const key of keys) {
    const value = user.app_metadata?.[key];
    if (typeof value === "string" && value) return value;
  }
  return null;
}

export function getPlatformRole(user: RoleMetadataUser): PlatformRole | null {
  return readMetadataValue(user, ["platform_role", "role"]);
}

export function isPlatformAdminUser(user: RoleMetadataUser): boolean {
  const role = getPlatformRole(user);
  return role !== null && PLATFORM_ADMIN_ROLES.has(role);
}

export function getAccountStatus(user: RoleMetadataUser): string {
  return readMetadataValue(user, ["status"]) || "active";
}
