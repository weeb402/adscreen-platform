"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function login(formData: FormData) {
  const supabase = await createClient();

  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signup(formData: FormData) {
  const supabase = await createClient();

  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const orgName = (formData.get("orgName") as string)?.trim();

  if (!email || !password || !orgName) {
    return { error: "Email, password, and organization name are required." };
  }

  // Derive a slug from organization name
  const orgSlug = orgName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "my-organization";

  // 1. Sign up user with Supabase Auth
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password,
  });

  if (authError) {
    return { error: authError.message };
  }

  // If user session is active (or email confirmation is disabled/auto-confirmed)
  if (authData.user) {
    // 2. Call secure database RPC to initialize organization and assign 'owner' role
    const { error: rpcError } = await supabase.rpc("create_organization_for_user", {
      org_name: orgName,
      org_slug: `${orgSlug}-${Math.random().toString(36).substring(2, 6)}`,
    });

    if (rpcError) {
      // In case session hasn't started yet because of email confirmation requirement
      console.warn("Organization initialization RPC notice:", rpcError.message);
    }
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function forgotPassword(formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;

  if (!email) {
    return { error: "Email address is required." };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/auth/callback?next=/settings/profile`,
  });

  if (error) {
    return { error: error.message };
  }

  return { success: "Password reset link sent! Check your email inbox." };
}
