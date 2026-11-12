import { createAdminClient } from "@/lib/supabase/admin";
import {
  getPlanDefinition,
  normalizePlan,
  normalizePlanStatus,
  type BillingPlan,
  type PlanStatus,
} from "@/lib/billing/plans";

type BillingStateInput = {
  orgId: string;
  plan?: BillingPlan | string | null;
  status: PlanStatus | string;
  planExpiryDate?: string | null;
  syncQuotas?: boolean;
};

/**
 * Applies a provider subscription state to the authoritative organization
 * row and mirrors it into legacy owner metadata. Called only by trusted
 * server-side billing routes.
 */
export async function applyBillingState({
  orgId,
  plan,
  status,
  planExpiryDate,
  syncQuotas = true,
}: BillingStateInput) {
  if (!orgId) return { ok: false as const, error: "Missing organization id." };

  const admin = createAdminClient();
  const normalizedStatus = normalizePlanStatus(status);
  const normalizedPlan = normalizePlan(plan);
  const update: Record<string, unknown> = {
    plan_status: normalizedStatus,
  };

  if (plan) {
    update.plan = normalizedPlan;
    if (syncQuotas && normalizedPlan !== "custom") {
      const definition = getPlanDefinition(normalizedPlan);
      update.max_screens = definition.maxScreens;
      update.max_storage_bytes = definition.maxStorageBytes;
    }
  }

  if (planExpiryDate !== undefined) {
    update.plan_expiry_date = planExpiryDate;
  }

  const { error } = await admin
    .from("organizations")
    .update(update)
    .eq("id", orgId);

  if (error) return { ok: false as const, error: error.message };

  // Best-effort legacy metadata sync. The organization row remains the
  // source of truth if this fails.
  try {
    const { data: member } = await admin
      .from("org_members")
      .select("user_id")
      .eq("org_id", orgId)
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();

    if (member?.user_id) {
      const { data: userData } = await admin.auth.admin.getUserById(
        member.user_id
      );
      if (userData?.user) {
        const metadata: Record<string, unknown> = {
          ...(userData.user.user_metadata || {}),
          plan: normalizedPlan,
          plan_status: normalizedStatus,
          status: normalizedStatus === "suspended" ? "suspended" : "active",
        };
        if (plan) {
          const definition = getPlanDefinition(normalizedPlan);
          const syncDefaults = syncQuotas && normalizedPlan !== "custom";
          metadata.screen_limit = syncDefaults
            ? definition.maxScreens
            : userData.user.user_metadata?.screen_limit;
          metadata.storage_limit_mb = syncDefaults
            ? Math.round(definition.maxStorageBytes / (1024 * 1024))
            : userData.user.user_metadata?.storage_limit_mb;
        }
        if (planExpiryDate !== undefined) {
          metadata.plan_expiry_date = planExpiryDate;
        }
        await admin.auth.admin.updateUserById(member.user_id, {
          user_metadata: metadata,
        });
      }
    }
  } catch {
    // Ignore metadata synchronization errors.
  }

  return { ok: true as const, plan: normalizedPlan, status: normalizedStatus };
}
