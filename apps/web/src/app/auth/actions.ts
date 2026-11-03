"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function login(formData: FormData) {
  try {
    const supabase = await createClient();

    const email = (formData.get("email") as string)?.trim();
    const password = formData.get("password") as string;

    if (!email || !password) {
      return { error: "Email and password are required." };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (error.message.toLowerCase().includes("email not confirmed")) {
        return {
          error: "Aapki email abhi confirm nahi hui hai. Kripya apna inbox check karke email verify karein, fir login karein.",
          unconfirmed: true,
          email,
        };
      }
      return { error: error.message };
    }

    revalidatePath("/", "layout");
    redirect("/dashboard");
  } catch (err: unknown) {
    if (err && typeof err === "object" && "digest" in err) {
      // Re-throw Next.js redirect exception
      throw err;
    }
    const msg = err instanceof Error ? err.message : "Authentication service unreachable";
    if (msg.includes("fetch failed")) {
      return {
        error: "Cannot connect to Supabase backend. Please verify your internet connection or Supabase settings.",
      };
    }
    return { error: msg };
  }
}

export async function signup(formData: FormData) {
  try {
    const supabase = await createClient();

    const email = (formData.get("email") as string)?.trim();
    const password = formData.get("password") as string;
    const orgName = (formData.get("orgName") as string)?.trim();

    if (!email || !password || !orgName) {
      return { error: "Email, password, and organization name are required." };
    }

    // Derive a slug from organization name
    const orgSlug =
      orgName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "my-organization";

    // 1. Sign up user with Supabase Auth + metadata
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          org_name: orgName,
        },
      },
    });

    if (authError) {
      return { error: authError.message };
    }

    // 2. If email confirmation is required by Supabase (no active session yet)
    if (!authData.session) {
      return {
        success: true,
        needsEmailConfirmation: true,
        email,
        orgName,
      };
    }

    // 3. If session is immediately active (auto-confirm enabled on project)
    if (authData.user) {
      const { error: rpcError } = await supabase.rpc("create_organization_for_user", {
        org_name: orgName,
        org_slug: `${orgSlug}-${Math.random().toString(36).substring(2, 6)}`,
      });

      if (rpcError) {
        console.warn("Organization initialization RPC notice:", rpcError.message);
      }
    }

    revalidatePath("/", "layout");
    redirect("/dashboard");
  } catch (err: unknown) {
    if (err && typeof err === "object" && "digest" in err) {
      // Re-throw Next.js redirect exception
      throw err;
    }
    const msg = err instanceof Error ? err.message : "Registration service unreachable";
    if (msg.includes("fetch failed")) {
      return {
        error: "Cannot connect to Supabase backend. Please verify your internet connection or Supabase configuration.",
      };
    }
    return { error: msg };
  }
}

export async function resendConfirmation(email: string) {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    if (error) {
      return { error: error.message };
    }
    return { success: true };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to resend confirmation email." };
  }
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function forgotPassword(formData: FormData) {
  try {
    const supabase = await createClient();
    const email = (formData.get("email") as string)?.trim();

    if (!email) {
      return { error: "Email is required." };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      return { error: error.message };
    }

    return { success: "Password reset link sent. Please check your email." };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "An error occurred." };
  }
}
