import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUSINESS_TYPES = [
  "Retail",
  "Café or restaurant",
  "Clinic",
  "Salon",
  "Showroom",
  "Events",
  "Other",
] as const;

type BusinessType = (typeof BUSINESS_TYPES)[number];

/**
 * Accept ASCII fallbacks from older forms/clients while always storing the
 * canonical UTF-8 spelling.
 */
function normalizeBusinessType(value: string): string {
  const compact = value.trim().replace(/\s+/g, " ");
  const aliases: Record<string, BusinessType> = {
    "Cafe or restaurant": "Café or restaurant",
    "Café or restaurant": "Café or restaurant",
    "Cafe or Restaurant": "Café or restaurant",
    "Café or Restaurant": "Café or restaurant",
  };
  return aliases[compact] || compact;
}

const leadSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please provide a valid email address").max(200),
  phone: z.string().trim().max(30).optional(),
  business_type: z
    .string()
    .trim()
    .max(60)
    .transform(normalizeBusinessType)
    .pipe(
      z.enum(BUSINESS_TYPES, {
        message: "Please choose a valid business type",
      })
    ),
  message: z.string().trim().max(1000).optional(),
  consent: z.literal(true, {
    message: "You must accept the contact consent to proceed",
  }),
  source: z.string().trim().max(80).optional(),
  // Honeypots used by the landing form.
  hp: z.string().max(200).optional(),
  website: z.string().max(200).optional(),
});

// In-memory sliding window: 5 submissions per hour per hashed IP.
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const rateLimitMap = new Map<string, number[]>();

function isRateLimited(ipHash: string): boolean {
  const now = Date.now();
  const recent = (rateLimitMap.get(ipHash) || []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS
  );

  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    rateLimitMap.set(ipHash, recent);
    return true;
  }

  recent.push(now);
  rateLimitMap.set(ipHash, recent);
  return false;
}

function allowedOrigins(request: NextRequest): Set<string> {
  const origins = new Set<string>([
    "http://localhost:3001",
    "http://127.0.0.1:3001",
  ]);

  for (const value of [
    process.env.NEXT_PUBLIC_LANDING_URL,
    process.env.LANDING_URL,
    process.env.LEADS_ALLOWED_ORIGINS,
  ]) {
    if (!value) continue;
    // LEADS_ALLOWED_ORIGINS is a comma-separated list.
    for (const entry of value.split(",")) {
      const trimmed = entry.trim().replace(/\/$/, "");
      if (trimmed) origins.add(trimmed);
    }
  }

  try {
    origins.add(new URL(request.url).origin);
  } catch {
    // Ignore malformed request URLs.
  }

  return origins;
}

function resolveOrigin(request: NextRequest): string | null {
  const origin = request.headers.get("origin");
  // Non-browser clients (curl, server-to-server) have no Origin header.
  if (!origin) return null;
  return allowedOrigins(request).has(origin.replace(/\/$/, ""))
    ? origin
    : null;
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null
) {
  const headers = new Headers();
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Vary", "Origin");
  }
  return NextResponse.json(body, { status, headers });
}

export async function OPTIONS(request: NextRequest) {
  const origin = resolveOrigin(request);
  if (request.headers.get("origin") && !origin) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }
  return new NextResponse(null, {
    status: 204,
    headers: origin
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        }
      : undefined,
  });
}

export async function POST(request: NextRequest) {
  const origin = resolveOrigin(request);
  if (request.headers.get("origin") && !origin) {
    return jsonResponse({ error: "Origin not allowed" }, 403, null);
  }

  try {
    const contentLength = request.headers.get("content-length");
    if (contentLength && Number.parseInt(contentLength, 10) > 100 * 1024) {
      return jsonResponse({ error: "Payload too large" }, 413, origin);
    }

    const rawBody = await request.text();
    if (rawBody.length > 100 * 1024) {
      return jsonResponse({ error: "Payload too large" }, 413, origin);
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400, origin);
    }

    const result = leadSchema.safeParse(body);
    if (!result.success) {
      const firstError =
        result.error.issues[0]?.message || "Invalid input data";
      return jsonResponse({ error: firstError }, 400, origin);
    }

    const { name, email, phone, business_type, message, source, hp, website } =
      result.data;

    // Silently accept bot submissions without writing PII.
    if ((hp && hp.length > 0) || (website && website.length > 0)) {
      return jsonResponse(
        { success: true, message: "Request received." },
        200,
        origin
      );
    }

    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-real-ip") ||
      "127.0.0.1";

    const salt = process.env.LEADS_IP_HASH_SALT || "";
    const ipHash = crypto
      .createHash("sha256")
      .update(`${salt}:${clientIp}`)
      .digest("hex")
      .slice(0, 32);

    if (isRateLimited(ipHash)) {
      return jsonResponse(
        { error: "Too many requests. Please try again in an hour." },
        429,
        origin
      );
    }

    const admin = createAdminClient();
    const { error } = await admin.from("leads").insert({
      name,
      email,
      phone: phone || null,
      business_type,
      message: message || null,
      consent: true,
      source: source || "landing_page",
      ip_hash: ipHash,
    });

    if (error) {
      console.error("Lead insert failed:", error.message);
      return jsonResponse(
        {
          error:
            "Unable to process request at this moment. Please try again.",
        },
        500,
        origin
      );
    }

    // Non-PII audit log.
    console.log(
      `[Lead Captured] Source: ${source || "landing_page"}, Type: ${business_type}, Timestamp: ${new Date().toISOString()}`
    );

    return jsonResponse(
      { success: true, message: "Thanks, we will contact you." },
      200,
      origin
    );
  } catch (err: unknown) {
    console.error("Lead submission error:", err);
    return jsonResponse({ error: "Internal server error" }, 500, origin);
  }
}
