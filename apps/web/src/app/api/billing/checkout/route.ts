import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizePlan, type BillingPlan } from "@/lib/billing/plans";

const STRIPE_PRICE_ENV: Record<BillingPlan, string> = {
  starter: "STRIPE_PRICE_STARTER",
  standard: "STRIPE_PRICE_STANDARD",
  enterprise: "STRIPE_PRICE_ENTERPRISE",
  custom: "STRIPE_PRICE_CUSTOM",
};

const RAZORPAY_PLAN_ENV: Record<BillingPlan, string> = {
  starter: "RAZORPAY_PLAN_STARTER",
  standard: "RAZORPAY_PLAN_STANDARD",
  enterprise: "RAZORPAY_PLAN_ENTERPRISE",
  custom: "RAZORPAY_PLAN_CUSTOM",
};

function appOrigin(request: NextRequest) {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  return configured || request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    let body: Record<string, unknown> = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const plan = normalizePlan(body.plan);
    const { data: member } = await supabase
      .from("org_members")
      .select("org_id, role")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!member || !["owner", "admin"].includes(member.role)) {
      return NextResponse.json(
        { error: "Only an organization owner or admin can manage billing." },
        { status: 403 }
      );
    }

    const provider = (process.env.BILLING_PROVIDER || "manual").toLowerCase();
    const origin = appOrigin(request);
    const successUrl = `${origin}/client?billing=success&plan=${plan}`;
    const cancelUrl = `${origin}/client?billing=cancelled&plan=${plan}`;

    if (provider === "stripe") {
      const secretKey = process.env.STRIPE_SECRET_KEY;
      const priceId = process.env[STRIPE_PRICE_ENV[plan]];

      if (!secretKey || !priceId) {
        return NextResponse.json({
          configured: false,
          provider,
          plan,
          message:
            "Online billing is not configured yet. Contact your platform administrator to activate this plan.",
        });
      }

      const params = new URLSearchParams();
      params.set("mode", "subscription");
      params.set("line_items[0][price]", priceId);
      params.set("line_items[0][quantity]", "1");
      params.set("success_url", successUrl);
      params.set("cancel_url", cancelUrl);
      params.set("client_reference_id", member.org_id);
      params.set("metadata[org_id]", member.org_id);
      params.set("metadata[plan]", plan);
      params.set("subscription_data[metadata][org_id]", member.org_id);
      params.set("subscription_data[metadata][plan]", plan);
      if (user.email) params.set("customer_email", user.email);

      const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      const data = (await response.json()) as {
        url?: string;
        error?: { message?: string };
      };

      if (!response.ok || !data.url) {
        return NextResponse.json(
          { error: data.error?.message || "Stripe checkout could not be created." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        configured: true,
        provider,
        plan,
        checkoutUrl: data.url,
      });
    }

    if (provider === "razorpay") {
      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      const planId = process.env[RAZORPAY_PLAN_ENV[plan]];

      if (!keyId || !keySecret || !planId) {
        return NextResponse.json({
          configured: false,
          provider,
          plan,
          message:
            "Online billing is not configured yet. Contact your platform administrator to activate this plan.",
        });
      }

      const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          plan_id: planId,
          total_count: 12,
          quantity: 1,
          customer_notify: 1,
          notes: {
            org_id: member.org_id,
            plan,
            contact_email: user.email || "",
          },
        }),
      });
      const data = (await response.json()) as {
        short_url?: string;
        error?: { description?: string };
      };

      if (!response.ok || !data.short_url) {
        return NextResponse.json(
          {
            error:
              data.error?.description ||
              "Razorpay checkout could not be created.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        configured: true,
        provider,
        plan,
        checkoutUrl: data.short_url,
      });
    }

    return NextResponse.json({
      configured: false,
      provider,
      plan,
      message:
        "Online billing is not configured. Contact your platform administrator to activate this plan.",
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create checkout.",
      },
      { status: 500 }
    );
  }
}
