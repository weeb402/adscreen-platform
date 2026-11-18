export type BillingPlan = "starter" | "standard" | "enterprise" | "custom";

export type PlanStatus = "active" | "trialing" | "past_due" | "suspended";

export const DEFAULT_MAX_SCREENS = 5;
export const DEFAULT_MAX_STORAGE_BYTES = 1024 * 1024 * 1024; // 1 GB cloud quota

export const PLAN_CATALOG: Record<
  BillingPlan,
  { label: string; maxScreens: number; maxStorageBytes: number }
> = {
  starter: {
    label: "Starter",
    maxScreens: 2,
    maxStorageBytes: 1024 * 1024 * 1024,
  },
  standard: {
    label: "Standard",
    maxScreens: 5,
    maxStorageBytes: 1024 * 1024 * 1024,
  },
  enterprise: {
    label: "Enterprise",
    maxScreens: 25,
    maxStorageBytes: 1024 * 1024 * 1024,
  },
  custom: {
    label: "Custom",
    maxScreens: DEFAULT_MAX_SCREENS,
    maxStorageBytes: DEFAULT_MAX_STORAGE_BYTES,
  },
};

export function normalizePlan(value: unknown): BillingPlan {
  return value === "starter" ||
    value === "standard" ||
    value === "enterprise" ||
    value === "custom"
    ? value
    : "standard";
}

export function getPlanDefinition(plan: unknown) {
  return PLAN_CATALOG[normalizePlan(plan)];
}

export function normalizePlanStatus(value: unknown): PlanStatus {
  return value === "active" ||
    value === "trialing" ||
    value === "past_due" ||
    value === "suspended"
    ? value
    : "active";
}

export function planStatusFromProviderStatus(value: unknown): PlanStatus {
  const status = typeof value === "string" ? value.toLowerCase() : "";

  if (status === "active" || status === "trialing") return status;
  if (status === "past_due" || status === "unpaid" || status === "incomplete") {
    return "past_due";
  }
  if (
    status === "canceled" ||
    status === "cancelled" ||
    status === "suspended" ||
    status === "expired" ||
    status === "paused"
  ) {
    return "suspended";
  }
  return "active";
}
