import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_MAX_SCREENS,
  DEFAULT_MAX_STORAGE_BYTES,
  normalizePlan,
  normalizePlanStatus,
  type BillingPlan,
  type PlanStatus,
} from "@/lib/billing/plans";
import { CLIENT_STORAGE_QUOTA_BYTES } from "@/lib/media/limits";

export type OrganizationQuota = {
  orgId: string;
  plan: BillingPlan;
  planStatus: PlanStatus;
  maxScreens: number;
  maxStorageBytes: number;
  planExpiryDate: string | null;
};

export type QuotaCheck =
  | {
      ok: true;
      used: number;
      limit: number;
      remaining: number;
    }
  | {
      ok: false;
      status: 402 | 403;
      code:
        | "PLAN_SUSPENDED"
        | "SCREEN_LIMIT_REACHED"
        | "STORAGE_LIMIT_REACHED"
        | "QUOTA_READ_FAILED";
      error: string;
      used: number;
      limit: number;
      remaining: number;
    };

export async function getOrganizationQuota(
  orgId: string
): Promise<OrganizationQuota | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("organizations")
    .select(
      "id, plan, plan_status, plan_expiry_date, max_screens, max_storage_bytes"
    )
    .eq("id", orgId)
    .maybeSingle();

  if (error || !data) return null;

  const configuredStorage = Number.isFinite(data.max_storage_bytes)
    ? Number(data.max_storage_bytes)
    : DEFAULT_MAX_STORAGE_BYTES;

  return {
    orgId: data.id,
    plan: normalizePlan(data.plan),
    planStatus: normalizePlanStatus(data.plan_status),
    maxScreens: Number.isFinite(data.max_screens)
      ? Number(data.max_screens)
      : DEFAULT_MAX_SCREENS,
    maxStorageBytes: Math.min(configuredStorage, CLIENT_STORAGE_QUOTA_BYTES),
    planExpiryDate: data.plan_expiry_date || null,
  };
}

export async function getOrganizationUsage(orgId: string) {
  const admin = createAdminClient();

  const [screensRes, mediaRes] = await Promise.all([
    admin
      .from("devices")
      .select("id", { count: "exact", head: true })
      .eq("org_id", orgId)
      .neq("status", "revoked"),
    admin
      .from("media_assets")
      .select("size_bytes")
      .eq("org_id", orgId)
      .is("deleted_at", null),
  ]);

  const storageBytes = (mediaRes.data || []).reduce(
    (total, item) => total + Number(item.size_bytes || 0),
    0
  );

  return {
    screens: screensRes.count || 0,
    storageBytes,
  };
}

function quotaFailure(
  quota: OrganizationQuota,
  status: 402 | 403,
  code:
    | "PLAN_SUSPENDED"
    | "SCREEN_LIMIT_REACHED"
    | "STORAGE_LIMIT_REACHED"
    | "QUOTA_READ_FAILED",
  used: number,
  limit: number
): QuotaCheck {
  let error = "Plan quota check failed.";
  if (code === "PLAN_SUSPENDED") {
    error =
      "Account suspended. Contact your platform administrator to reactivate the plan.";
  } else if (code === "SCREEN_LIMIT_REACHED") {
    error = `Screen limit reached (${used}/${limit}). Upgrade your plan to pair more screens.`;
  } else if (code === "STORAGE_LIMIT_REACHED") {
    const usedMb = (used / (1024 * 1024)).toFixed(1);
    const limitMb = Math.round(limit / (1024 * 1024)).toLocaleString("en-US");
    error = `Storage limit exceeded (${usedMb} MB / ${limitMb} MB). Delete unused media to reclaim space, or contact support to increase your quota.`;
  }

  return {
    ok: false,
    status,
    code,
    error,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

export async function checkScreenCapacity(
  orgId: string,
  additionalScreens = 1
): Promise<QuotaCheck> {
  const quota = await getOrganizationQuota(orgId);
  if (!quota) {
    return quotaFailure(
      {
        orgId,
        plan: "standard",
        planStatus: "active",
        maxScreens: DEFAULT_MAX_SCREENS,
        maxStorageBytes: DEFAULT_MAX_STORAGE_BYTES,
        planExpiryDate: null,
      },
      402,
      "QUOTA_READ_FAILED",
      0,
      0
    );
  }

  if (quota.planStatus === "suspended") {
    return quotaFailure(
      quota,
      403,
      "PLAN_SUSPENDED",
      0,
      quota.maxScreens
    );
  }

  const usage = await getOrganizationUsage(orgId);
  if (usage.screens + additionalScreens > quota.maxScreens) {
    return quotaFailure(
      quota,
      402,
      "SCREEN_LIMIT_REACHED",
      usage.screens + Math.max(0, additionalScreens),
      quota.maxScreens
    );
  }

  return {
    ok: true,
    used: usage.screens,
    limit: quota.maxScreens,
    remaining: Math.max(0, quota.maxScreens - usage.screens),
  };
}

export async function checkStorageCapacity(
  orgId: string,
  additionalBytes: number
): Promise<QuotaCheck> {
  const quota = await getOrganizationQuota(orgId);
  if (!quota) {
    return quotaFailure(
      {
        orgId,
        plan: "standard",
        planStatus: "active",
        maxScreens: DEFAULT_MAX_SCREENS,
        maxStorageBytes: DEFAULT_MAX_STORAGE_BYTES,
        planExpiryDate: null,
      },
      402,
      "QUOTA_READ_FAILED",
      0,
      0
    );
  }

  if (quota.planStatus === "suspended") {
    return quotaFailure(
      quota,
      403,
      "PLAN_SUSPENDED",
      0,
      quota.maxStorageBytes
    );
  }

  const usage = await getOrganizationUsage(orgId);
  const requested = Math.max(0, additionalBytes);
  if (usage.storageBytes + requested > quota.maxStorageBytes) {
    return quotaFailure(
      quota,
      402,
      "STORAGE_LIMIT_REACHED",
      usage.storageBytes + requested,
      quota.maxStorageBytes
    );
  }

  return {
    ok: true,
    used: usage.storageBytes,
    limit: quota.maxStorageBytes,
    remaining: Math.max(0, quota.maxStorageBytes - usage.storageBytes),
  };
}
