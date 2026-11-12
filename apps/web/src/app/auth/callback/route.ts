import { NextResponse } from "next/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  const supabase = await createClient();

  // 1. Verify OTP using token_hash (standard in Supabase confirmation emails)
  if (token_hash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });

    if (!error && data.user) {
      // Auto-provision organization if missing
      await ensureUserOrganization(supabase, data.user);
      return NextResponse.redirect(new URL(next, origin));
    }

    // Redirect to login with error parameter
    const errorMsg = encodeURIComponent(error?.message || "Verification link is invalid or expired.");
    return NextResponse.redirect(new URL(`/login?error=${errorMsg}`, origin));
  }

  // 2. PKCE code exchange
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await ensureUserOrganization(supabase, data.user);
      return NextResponse.redirect(new URL(next, origin));
    }

    const errorMsg = encodeURIComponent(error?.message || "Authentication code exchange failed.");
    return NextResponse.redirect(new URL(`/login?error=${errorMsg}`, origin));
  }

  // Fallback redirect
  return NextResponse.redirect(new URL("/login", origin));
}

async function ensureUserOrganization(supabase: any, user: any) {
  try {
    // Platform administrators must never get an unintended personal org.
    const platformRole = user.app_metadata?.role || user.user_metadata?.role;
    if (platformRole === "super_admin" || platformRole === "admin") {
      return;
    }

    const { data: member } = await supabase
      .from("org_members")
      .select("org_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!member) {
      const rawOrgName = (user.user_metadata?.org_name as string)?.trim() || "My Organization";
      const orgSlug =
        rawOrgName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "my-org";

      await supabase.rpc("create_organization_for_user", {
        org_name: rawOrgName,
        org_slug: `${orgSlug}-${Math.random().toString(36).substring(2, 6)}`,
      });
    }
  } catch (err) {
    console.error("Organization provisioning check failed:", err);
  }
}
