import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import {
  getAccountStatus,
  getPlatformRole,
  isPlatformAdminUser,
  type PlatformRole,
} from "./platform-role";

export {
  getAccountStatus,
  getPlatformRole,
  isPlatformAdminUser,
  type PlatformRole,
} from "./platform-role";
export type OrgRole = "owner" | "admin" | "editor" | "viewer";

export type GuardSuccess = {
  ok: true;
  user: User;
  platformRole: PlatformRole | null;
  isPlatformAdmin: boolean;
  orgId: string | null;
  orgRole: OrgRole | null;
};

export type GuardFailure = {
  ok: false;
  error: string;
  status: number;
};

export type GuardResult = GuardSuccess | GuardFailure;

const ORG_ROLES = new Set<OrgRole>(["owner", "admin", "editor", "viewer"]);

export function normalizeOrgRole(role: unknown): OrgRole | null {
  return typeof role === "string" && ORG_ROLES.has(role as OrgRole)
    ? (role as OrgRole)
    : null;
}

/**
 * Pure authorization decision used by requireOrgScope and unit tests.
 */
export function canAccessOrg(input: {
  isPlatformAdmin: boolean;
  membershipOrgId?: string | null;
  targetOrgId: string;
  membershipRole?: string | null;
  allowedOrgRoles?: string[];
}): boolean {
  if (!input.targetOrgId) return false;

  // Verified platform admins may operate across tenants.
  if (input.isPlatformAdmin) return true;

  if (!input.membershipOrgId || input.membershipOrgId !== input.targetOrgId) {
    return false;
  }

  if (!input.allowedOrgRoles || input.allowedOrgRoles.length === 0) {
    return true;
  }

  const role = normalizeOrgRole(input.membershipRole);
  return role !== null && input.allowedOrgRoles.includes(role);
}

async function loadUser(): Promise<
  { ok: true; user: User } | { ok: false; error: string; status: number }
> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { ok: false, error: "Authentication required.", status: 401 };
  }

  return { ok: true, user };
}

/**
 * Requires a signed-in user, and optionally one of the given **platform**
 * roles (`super_admin`/`admin`). Do NOT pass org roles such as `owner` or
 * `editor` here: client accounts have a platform role of `client`, while their
 * organization role lives in `org_members` and must be checked with
 * `requireOrgScope`.
 *
 * Platform admins always satisfy role checks.
 */
export async function requireRole(allowedRoles: string[] = []): Promise<GuardResult> {
  const loaded = await loadUser();
  if (!loaded.ok) return loaded;

  const { user } = loaded;
  const platformRole = getPlatformRole(user);
  const isAdmin = isPlatformAdminUser(user);

  if (!isAdmin && allowedRoles.length > 0 && !allowedRoles.includes(platformRole || "")) {
    return {
      ok: false,
      error: "Permission denied: insufficient role.",
      status: 403,
    };
  }

  return {
    ok: true,
    user,
    platformRole,
    isPlatformAdmin: isAdmin,
    orgId: null,
    orgRole: null,
  };
}

/**
 * Requires that the signed-in user belongs to the target organization, unless
 * they are a verified platform admin. Optionally restricts the member's org
 * role.
 */
export async function requireOrgScope(
  orgId: string,
  allowedOrgRoles: string[] = []
): Promise<GuardResult> {
  const loaded = await loadUser();
  if (!loaded.ok) return loaded;

  const { user } = loaded;
  const platformRole = getPlatformRole(user);
  const isAdmin = isPlatformAdminUser(user);

  if (!orgId) {
    return { ok: false, error: "Organization scope is required.", status: 400 };
  }

  if (isAdmin) {
    return {
      ok: true,
      user,
      platformRole,
      isPlatformAdmin: true,
      orgId,
      orgRole: null,
    };
  }

  const supabase = await createClient();
  const { data: member, error } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .eq("org_id", orgId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message, status: 500 };
  }

  if (
    !canAccessOrg({
      isPlatformAdmin: false,
      membershipOrgId: member?.org_id,
      targetOrgId: orgId,
      membershipRole: member?.role,
      allowedOrgRoles,
    })
  ) {
    return {
      ok: false,
      error: "Permission denied: you do not have access to this organization.",
      status: 403,
    };
  }

  return {
    ok: true,
    user,
    platformRole,
    isPlatformAdmin: false,
    orgId,
    orgRole: normalizeOrgRole(member?.role),
  };
}

/**
 * Returns the caller's primary organization membership (used by actions that
 * operate on "the current org" rather than an explicit org id).
 */
export async function getPrimaryOrgMembership(userId: string): Promise<{
  orgId: string;
  role: OrgRole;
} | null> {
  const supabase = await createClient();
  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  const role = normalizeOrgRole(member?.role);
  if (!member?.org_id || !role) return null;
  return { orgId: member.org_id, role };
}
