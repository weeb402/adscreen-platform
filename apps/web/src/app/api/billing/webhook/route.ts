import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { applyBillingState } from "@/lib/billing/apply";
import {
  normalizePlan,
  planStatusFromProviderStatus,
  type PlanStatus,
} from "@/lib/billing/plans";

export const runtime = "nodejs";

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyStripeSignature(
  payload: string,
  signatureHeader: string,
  secret: string
) {
  const parts = signatureHeader.split(",");
  const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
  const signatures = parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));

  if (!timestamp || signatures.length === 0) return false;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");

  return signatures.some((signature) => safeEqual(expected, signature));
}

function verifyRazorpaySignature(
  payload: string,
  signature: string,
  secret: string
) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return safeEqual(expected, signature);
}

function unixToIso(value: unknown) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return new Date(seconds * 1000).toISOString();
}

type NormalizedBillingEvent = {
  event: string;
  orgId?: string;
  plan?: string;
  status: PlanStatus;
  planExpiryDate?: string;
};

function normalizeStripeEvent(event: {
  type?: string;
  data?: { object?: Record<string, unknown> };
}): NormalizedBillingEvent | null {
  const type = event.type || "";
  const object = event.data?.object || {};
  const metadata = (object.metadata ||
    (object.subscription_details as { metadata?: Record<string, string> } | undefined)
      ?.metadata ||
    (object.lines as { data?: Array<{ metadata?: Record<string, string> }> } | undefined)
      ?.data?.[0]?.metadata ||
    {}) as Record<string, string>;

  const orgId =
    metadata.org_id ||
    (typeof object.client_reference_id === "string"
      ? object.client_reference_id
      : undefined);
  const plan = metadata.plan ? normalizePlan(metadata.plan) : undefined;
  const periodEnd =
    unixToIso(object.current_period_end) ||
    unixToIso(object.period_end) ||
    undefined;

  let status: PlanStatus | null = null;
  if (type === "checkout.session.completed") status = "active";
  else if (
    type === "customer.subscription.created" ||
    type === "customer.subscription.updated"
  ) {
    status = planStatusFromProviderStatus(object.status);
  } else if (type === "customer.subscription.deleted") {
    status = "suspended";
  } else if (
    type === "invoice.paid" ||
    type === "invoice.payment_succeeded"
  ) {
    status = "active";
  } else if (type === "invoice.payment_failed") {
    status = "past_due";
  }

  if (!status || !orgId) return null;
  return {
    event: type,
    orgId,
    plan,
    status,
    planExpiryDate: periodEnd,
  };
}

function normalizeRazorpayEvent(body: {
  event?: string;
  payload?: Record<
    string,
    { entity?: Record<string, unknown> } | undefined
  >;
}): NormalizedBillingEvent | null {
  const type = body.event || "";
  const subscription = body.payload?.subscription?.entity;
  const payment = body.payload?.payment?.entity;
  const entity = subscription || payment;
  if (!entity) return null;

  const notes = (entity.notes || {}) as Record<string, string>;
  const orgId = notes.org_id;
  const plan = notes.plan ? normalizePlan(notes.plan) : undefined;
  if (!orgId) return null;

  let status: PlanStatus | null = null;
  if (
    type === "subscription.activated" ||
    type === "subscription.charged" ||
    type === "subscription.authenticated"
  ) {
    status = "active";
  } else if (
    type === "subscription.created" ||
    type === "subscription.pending"
  ) {
    status = "trialing";
  } else if (
    type === "subscription.halted" ||
    type === "subscription.cancelled" ||
    type === "subscription.expired"
  ) {
    status = "suspended";
  } else if (
    type === "subscription.paused" ||
    type === "payment.failed"
  ) {
    status = "past_due";
  }

  if (!status) return null;
  return {
    event: type,
    orgId,
    plan,
    status,
    planExpiryDate: unixToIso(entity.current_end),
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const stripeSignature = request.headers.get("stripe-signature");
  const razorpaySignature = request.headers.get("x-razorpay-signature");

  try {
    let normalized: NormalizedBillingEvent | null = null;
    let provider = "manual";

    if (stripeSignature) {
      provider = "stripe";
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!secret) {
        return NextResponse.json(
          { error: "Stripe webhook secret is not configured." },
          { status: 503 }
        );
      }
      if (!verifyStripeSignature(rawBody, stripeSignature, secret)) {
        return NextResponse.json(
          { error: "Invalid Stripe signature." },
          { status: 400 }
        );
      }
      normalized = normalizeStripeEvent(JSON.parse(rawBody));
    } else if (razorpaySignature) {
      provider = "razorpay";
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!secret) {
        return NextResponse.json(
          { error: "Razorpay webhook secret is not configured." },
          { status: 503 }
        );
      }
      if (!verifyRazorpaySignature(rawBody, razorpaySignature, secret)) {
        return NextResponse.json(
          { error: "Invalid Razorpay signature." },
          { status: 400 }
        );
      }
      normalized = normalizeRazorpayEvent(JSON.parse(rawBody));
    } else {
      const secret = process.env.BILLING_WEBHOOK_SECRET;
      if (!secret) {
        return NextResponse.json(
          { error: "Billing webhook secret is not configured." },
          { status: 503 }
        );
      }
      const authorization = request.headers.get("authorization") || "";
      const provided =
        authorization.replace(/^Bearer\s+/i, "") ||
        request.headers.get("x-billing-secret") ||
        "";
      if (!provided || !safeEqual(provided, secret)) {
        return NextResponse.json(
          { error: "Invalid billing webhook secret." },
          { status: 401 }
        );
      }

      const body = JSON.parse(rawBody) as Record<string, unknown>;
      const expiry = body.plan_expiry_date;
      normalized = {
        event: String(body.event || "manual.subscription.updated"),
        orgId: typeof body.org_id === "string" ? body.org_id : undefined,
        plan:
          typeof body.plan === "string" ? normalizePlan(body.plan) : undefined,
        status: planStatusFromProviderStatus(body.status),
        planExpiryDate:
          typeof expiry === "string"
            ? expiry
            : expiry
              ? unixToIso(expiry)
              : undefined,
      };
    }

    if (!normalized?.orgId) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const result = await applyBillingState({
      orgId: normalized.orgId,
      plan: normalized.plan,
      status: normalized.status,
      planExpiryDate: normalized.planExpiryDate,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: `Could not apply billing state: ${result.error}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      received: true,
      provider,
      event: normalized.event,
      org_id: normalized.orgId,
      plan: result.plan,
      status: result.status,
    });
  } catch (err: unknown) {
    console.error("Billing webhook failed", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Malformed billing webhook.",
      },
      { status: 400 }
    );
  }
}
