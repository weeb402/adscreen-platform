"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAuditEvent } from "@/lib/db/saas-store";
import { broadcastDeviceCommand } from "@/lib/device/broadcast";
import { getAccountStatus, getPlatformRole } from "@/lib/auth/guards";
import { normalizePlan, normalizePlanStatus, getPlanDefinition } from "@/lib/billing/plans";
import crypto from "node:crypto";

// In-memory rate limiting map: ipOrEmail -> { attempts, lockedUntil }
const loginRateLimit = new Map<string, { attempts: number; lockedUntil: number }>();

function checkRateLimit(key: string): { allowed: boolean; remainingMinutes?: number } {
  const now = Date.now();
  const entry = loginRateLimit.get(key);
  if (!entry) return { allowed: true };

  if (entry.lockedUntil > now) {
    const remainingMinutes = Math.ceil((entry.lockedUntil - now) / 60000);
    return { allowed: false, remainingMinutes };
  }

  if (entry.lockedUntil <= now && entry.attempts >= 5) {
    loginRateLimit.delete(key);
    return { allowed: true };
  }

  return { allowed: true };
}

function recordFailedLogin(key: string) {
  const now = Date.now();
  const entry = loginRateLimit.get(key) || { attempts: 0, lockedUntil: 0 };
  entry.attempts += 1;
  if (entry.attempts >= 5) {
    entry.lockedUntil = now + 15 * 60 * 1000; // 15-minute lockout
  }
  loginRateLimit.set(key, entry);
}

function clearRateLimit(key: string) {
  loginRateLimit.delete(key);
}

/**
 * Real Production Authentication: Email + Password with rate-limiting & role checks
 */
export async function login(formData: FormData): Promise<{
  error?: string;
} | undefined> {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const password = formData.get("password") as string;
  const portal = (formData.get("portal") as string) || "admin"; // "admin" | "client"

  if (!email || !password) {
    return { error: "Email address and password are required." };
  }

  const rateCheck = checkRateLimit(email);
  if (!rateCheck.allowed) {
    return {
      error: `Too many failed login attempts. Account temporarily locked. Please try again in ${rateCheck.remainingMinutes} minute(s).`,
    };
  }

  try {
    const supabase = await createClient();
    const { data: authData, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !authData.user) {
      recordFailedLogin(email);
      await logAuditEvent({
        actorEmail: email,
        action: "login_failed",
        entityType: "auth",
        metadata: { error: error?.message || "Invalid credentials", portal },
      });
      return { error: "Invalid email or password. Please check your credentials." };
    }

    clearRateLimit(email);

    // Roles/status are server-controlled app_metadata only. user_metadata is
    // self-service and is never consulted for authorization.
    const user = authData.user;
    const userRole = getPlatformRole(user) || "client";
    const userStatus = getAccountStatus(user);

    // Suspended account check
    if (userStatus === "suspended" && userRole !== "super_admin" && userRole !== "admin") {
      await supabase.auth.signOut();
      return {
        error: "Your account has been suspended by the platform administrator. Please contact support.",
      };
    }

    // Role-based portal separation
    if (portal === "admin") {
      if (userRole !== "super_admin" && userRole !== "admin") {
        await supabase.auth.signOut();
        return {
          error: "Access Denied: This account has Client permissions only. Please select the Client Portal tab to sign in.",
        };
      }
      await logAuditEvent({
        actorEmail: email,
        action: "admin_login_success",
        entityType: "auth",
        metadata: { role: userRole },
      });
      revalidatePath("/", "layout");
      redirect("/admin");
    } else {
      if (userRole === "super_admin" || userRole === "admin") {
        await supabase.auth.signOut();
        return {
          error: "Access Denied: This is a Super Admin account. Please select the Admin Portal tab to sign in.",
        };
      }
      await logAuditEvent({
        actorEmail: email,
        action: "client_login_success",
        entityType: "auth",
        metadata: { role: userRole },
      });
      revalidatePath("/", "layout");
      redirect("/client");
    }
  } catch (err: unknown) {
    if (err && typeof err === "object" && "digest" in err) {
      throw err; // Re-throw Next.js redirect
    }
    const msg = err instanceof Error ? err.message : "Authentication service unreachable";
    return { error: msg };
  }
}

/**
 * Secure Sign Out
 */
export async function signOut() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user?.email) {
    await logAuditEvent({
      actorEmail: user.email,
      action: "user_sign_out",
      entityType: "auth",
    });
  }

  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

/**
 * Request Password Reset Email (Production SMTP/Supabase Auth)
 */
export async function forgotPassword(formData: FormData): Promise<{
  error?: string;
  success?: boolean;
}> {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { error: "Please enter a valid email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return { error: error.message };
  }

  await logAuditEvent({
    actorEmail: email,
    action: "password_reset_requested",
    entityType: "auth",
  });

  return { success: true };
}

/**
 * Super Admin Action: Create a real client account
 */
export async function createClientAccount(formData: FormData) {
  try {
    const supabase = await createClient();
    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) return { error: "Authentication required." };

    const callerRole = getPlatformRole(currentUser);
    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return { error: "Permission denied: Super Admin authorization required." };
    }

    const name = (formData.get("name") as string)?.trim();
    const orgName = (formData.get("orgName") as string)?.trim();
    const email = (formData.get("email") as string)?.trim().toLowerCase();
    let password = (formData.get("password") as string)?.trim();
    const plan = normalizePlan(formData.get("plan"));
    const parsedScreenLimit = parseInt(
      (formData.get("screenLimit") as string) || "",
      10
    );
    const screenLimit = Number.isFinite(parsedScreenLimit)
      ? Math.max(0, parsedScreenLimit)
      : getPlanDefinition(plan).maxScreens;
    const parsedStorageLimitMb = parseInt(
      (formData.get("storageLimitMb") as string) || "",
      10
    );
    const storageLimitMb = Number.isFinite(parsedStorageLimitMb)
      ? Math.max(0, parsedStorageLimitMb)
      : Math.round(getPlanDefinition(plan).maxStorageBytes / (1024 * 1024));
    const expiryDays = parseInt(formData.get("expiryDays") as string) || 365;
    const notes = (formData.get("notes") as string)?.trim() || "";

    if (!name || !orgName || !email) {
      return { error: "Organization name, contact name, and client email are required." };
    }

    // Auto-generate secure password if not provided
    if (!password) {
      password = `AdScreen-${crypto.randomBytes(4).toString("hex")}!`;
    }

    const admin = createAdminClient();

    // Check if user already exists
    const { data: usersData } = await admin.auth.admin.listUsers();
    const existing = usersData?.users?.find((u) => u.email?.toLowerCase() === email);
    if (existing) {
      return { error: `An account with email ${email} already exists.` };
    }

    const planExpiryDate = new Date(Date.now() + expiryDays * 24 * 3600 * 1000).toISOString();

    // 1. Create client in Supabase Auth
    const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: {
        role: "client",
        status: "active",
        plan,
        plan_status: "active",
        screen_limit: screenLimit,
        storage_limit_mb: storageLimitMb,
        plan_expiry_date: planExpiryDate,
      },
      user_metadata: {
        full_name: name,
        contact_name: name,
        contact_email: email,
        org_name: orgName,
        notes,
      },
    });

    if (userErr || !createdUser?.user) {
      return { error: userErr?.message || "Failed to create client user account." };
    }

    const newUserId = createdUser.user.id;

    // 2. Create organization
    const orgSlug = `${orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-${crypto.randomBytes(2).toString("hex")}`;
    const { data: newOrg, error: orgErr } = await admin
      .from("organizations")
      .insert({
        name: orgName,
        slug: orgSlug,
        plan,
        plan_status: "active",
        plan_expiry_date: planExpiryDate,
        max_screens: screenLimit,
        max_storage_bytes: storageLimitMb * 1024 * 1024,
      })
      .select()
      .single();

    if (orgErr || !newOrg) {
      // Rollback user
      await admin.auth.admin.deleteUser(newUserId);
      return { error: orgErr?.message || "Failed to create organization profile." };
    }

    // 3. Link user to organization as owner
    await admin.from("org_members").insert({
      org_id: newOrg.id,
      user_id: newUserId,
      role: "owner",
    });

    // 4. Log audit event
    await logAuditEvent({
      orgId: newOrg.id,
      actorEmail: currentUser.email || "super_admin",
      action: "client_account_created",
      entityType: "client",
      entityId: newOrg.id,
      metadata: {
        clientName: name,
        orgName,
        email,
        plan,
        screenLimit,
      },
    });

    revalidatePath("/admin");

    return {
      success: true,
      credentials: {
        email,
        password,
        orgName,
        plan,
        screenLimit,
        expiryDate: planExpiryDate,
      },
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to create client account." };
  }
}

/**
 * Super Admin Action: Reset client password
 */
export async function resetClientPassword(clientEmail: string, customPassword?: string) {
  try {
    const supabase = await createClient();
    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) return { error: "Authentication required." };
    const callerRole = getPlatformRole(currentUser);
    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return { error: "Permission denied." };
    }

    const admin = createAdminClient();
    const { data: usersData } = await admin.auth.admin.listUsers();
    const targetUser = usersData?.users?.find((u) => u.email?.toLowerCase() === clientEmail.toLowerCase());

    if (!targetUser) return { error: "Client user not found." };

    const newPassword = customPassword?.trim() || `AdReset-${crypto.randomBytes(4).toString("hex")}!`;

    await admin.auth.admin.updateUserById(targetUser.id, {
      password: newPassword,
      email_confirm: true,
    });

    await logAuditEvent({
      actorEmail: currentUser.email || "super_admin",
      action: "client_password_reset",
      entityType: "client",
      entityId: targetUser.id,
      metadata: { clientEmail },
    });

    return {
      success: true,
      newPassword,
      email: clientEmail,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to reset password." };
  }
}

/**
 * Super Admin Action: Suspend or Reactivate a client
 */
export async function toggleClientStatus(clientEmail: string, newStatus: "active" | "suspended") {
  try {
    const supabase = await createClient();
    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) return { error: "Authentication required." };
    const callerRole = getPlatformRole(currentUser);
    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return { error: "Permission denied." };
    }

    const admin = createAdminClient();
    const { data: usersData } = await admin.auth.admin.listUsers();
    const targetUser = usersData?.users?.find((u) => u.email?.toLowerCase() === clientEmail.toLowerCase());

    if (!targetUser) return { error: "Client user not found." };

    // Status is authorization data: write it only to service-role-controlled
    // app_metadata. Legacy user_metadata is neither read nor trusted.
    await admin.auth.admin.updateUserById(targetUser.id, {
      app_metadata: {
        ...(targetUser.app_metadata || {}),
        status: newStatus,
      },
    });

    const { data: member } = await admin
      .from("org_members")
      .select("org_id")
      .eq("user_id", targetUser.id)
      .maybeSingle();

    // The organizations table is authoritative for plan/account status.
    if (member?.org_id) {
      await admin
        .from("organizations")
        .update({ plan_status: newStatus })
        .eq("id", member.org_id);
    }

    // If suspended, stop all playback on all their screens immediately
    if (newStatus === "suspended") {
      if (member?.org_id) {
        // Pause and clear kiosk
        await admin
          .from("devices")
          .update({ paused: true, kiosk_active: false, kiosk_desired: false })
          .eq("org_id", member.org_id);

        // Fetch their devices and send pause commands
        const { data: devices } = await admin.from("devices").select("id").eq("org_id", member.org_id);
        if (devices && devices.length > 0) {
          const commands = devices.map((d) => ({
            org_id: member.org_id,
            device_id: d.id,
            type: "pause",
            payload: { reason: "client_suspended" },
            status: "pending",
          }));
          await admin.from("device_commands").insert(commands);

          for (const d of devices) {
            await broadcastDeviceCommand(d.id, "pause", { reason: "client_suspended" });
          }
        }
      }
    }

    await logAuditEvent({
      actorEmail: currentUser.email || "super_admin",
      action: newStatus === "suspended" ? "client_suspended" : "client_reactivated",
      entityType: "client",
      entityId: targetUser.id,
      metadata: { clientEmail, status: newStatus },
    });

    revalidatePath("/admin");
    return { success: true, status: newStatus };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to toggle status." };
  }
}

/**
 * Super Admin Action: Update a client's plan, quotas, status and expiry.
 */
export async function updateClientPlan(formData: FormData) {
  try {
    const supabase = await createClient();
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();

    if (!currentUser) return { error: "Authentication required." };
    const callerRole = getPlatformRole(currentUser);
    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return { error: "Permission denied." };
    }

    const orgId = (formData.get("orgId") as string)?.trim();
    if (!orgId) return { error: "Organization is required." };

    const plan = normalizePlan(formData.get("plan"));
    const planStatus = normalizePlanStatus(formData.get("plan_status"));
    const screenLimit = Math.max(
      0,
      parseInt((formData.get("screenLimit") as string) || "0", 10) || 0
    );
    const storageLimitMb = Math.max(
      0,
      parseInt((formData.get("storageLimitMb") as string) || "0", 10) || 0
    );
    const expiryInput = (formData.get("planExpiryDate") as string)?.trim();
    let planExpiryDate: string | null = null;
    if (expiryInput) {
      const parsed = new Date(`${expiryInput}T23:59:59.000Z`);
      if (Number.isNaN(parsed.getTime())) {
        return { error: "Invalid plan expiry date." };
      }
      planExpiryDate = parsed.toISOString();
    }

    const admin = createAdminClient();
    const { data: org, error: updateError } = await admin
      .from("organizations")
      .update({
        plan,
        plan_status: planStatus,
        plan_expiry_date: planExpiryDate,
        max_screens: screenLimit,
        max_storage_bytes: storageLimitMb * 1024 * 1024,
      })
      .eq("id", orgId)
      .select("id, name")
      .maybeSingle();

    if (updateError || !org) {
      return { error: updateError?.message || "Organization not found." };
    }

    // Keep server-controlled auth claims in sync with the org row so the next
    // token refresh reflects the new plan/status.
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
          await admin.auth.admin.updateUserById(member.user_id, {
            app_metadata: {
              ...(userData.user.app_metadata || {}),
              plan,
              plan_status: planStatus,
              status: planStatus === "suspended" ? "suspended" : "active",
              screen_limit: screenLimit,
              storage_limit_mb: storageLimitMb,
              plan_expiry_date: planExpiryDate,
            },
          });
        }
      }
    } catch {
      // The organization row remains authoritative if legacy metadata
      // synchronization fails.
    }

    await logAuditEvent({
      actorEmail: currentUser.email || "super_admin",
      action: "client_plan_updated",
      entityType: "client",
      entityId: orgId,
      metadata: {
        plan,
        planStatus,
        screenLimit,
        storageLimitMb,
        planExpiryDate,
      },
    });

    revalidatePath("/admin");
    revalidatePath("/client");
    return {
      success: true,
      plan,
      plan_status: planStatus,
      screen_limit: screenLimit,
      storage_limit_mb: storageLimitMb,
      max_storage_bytes: storageLimitMb * 1024 * 1024,
      plan_expiry_date: planExpiryDate,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Failed to update client plan.",
    };
  }
}

/**
 * Super Admin Action: Delete a client account and data
 */
export async function deleteClientAccount(clientEmail: string) {
  try {
    const supabase = await createClient();
    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) return { error: "Authentication required." };
    const callerRole = getPlatformRole(currentUser);
    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return { error: "Permission denied." };
    }

    const admin = createAdminClient();
    const { data: usersData } = await admin.auth.admin.listUsers();
    const targetUser = usersData?.users?.find((u) => u.email?.toLowerCase() === clientEmail.toLowerCase());

    if (!targetUser) return { error: "Client user not found." };

    const { data: member } = await admin.from("org_members").select("org_id").eq("user_id", targetUser.id).maybeSingle();
    const orgId = member?.org_id;

    if (orgId) {
      // Delete device commands, pairing codes, devices, media
      await admin.from("device_commands").delete().eq("org_id", orgId);
      await admin.from("pairing_codes").delete().eq("org_id", orgId);
      await admin.from("devices").delete().eq("org_id", orgId);
      await admin.from("media_assets").delete().eq("org_id", orgId);
      await admin.from("org_members").delete().eq("org_id", orgId);
      await admin.from("organizations").delete().eq("id", orgId);
    }

    await admin.auth.admin.deleteUser(targetUser.id);

    await logAuditEvent({
      actorEmail: currentUser.email || "super_admin",
      action: "client_deleted",
      entityType: "client",
      metadata: { clientEmail, orgId },
    });

    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to delete client." };
  }
}
