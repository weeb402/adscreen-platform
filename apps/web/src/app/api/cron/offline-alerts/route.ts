import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OFFLINE_THRESHOLD_MS = 3 * 60 * 1000;

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const authorization = request.headers.get("authorization") || "";
  const provided =
    authorization.replace(/^Bearer\s+/i, "") ||
    request.headers.get("x-cron-secret") ||
    "";
  return Boolean(provided) && safeEqual(provided, secret);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function handle(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured." },
      { status: 503 }
    );
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: devices, error } = await admin
    .from("devices")
    .select(
      "id, org_id, name, last_seen_at, last_heartbeat_at, offline_alert_sent_at, created_at"
    )
    .in("status", ["active", "online"])
    .is("offline_alert_sent_at", null);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const now = Date.now();
  const offline = (devices || []).filter((device) => {
    const heartbeat = device.last_heartbeat_at || device.last_seen_at;
    const lastReport = heartbeat
      ? new Date(heartbeat).getTime()
      : new Date(device.created_at).getTime();
    return Number.isFinite(lastReport) && now - lastReport > OFFLINE_THRESHOLD_MS;
  });

  if (offline.length === 0) {
    return NextResponse.json({
      checked: devices?.length || 0,
      offline: 0,
      notified: 0,
      failed: 0,
    });
  }

  const nowIso = new Date(now).toISOString();
  const groups = new Map<string, typeof offline>();
  for (const device of offline) {
    const list = groups.get(device.org_id) || [];
    list.push(device);
    groups.set(device.org_id, list);
  }

  const orgIds = Array.from(groups.keys());
  const { data: orgs } = await admin
    .from("organizations")
    .select("id, name")
    .in("id", orgIds);

  let notified = 0;
  let failed = 0;

  for (const [orgId, orgDevices] of groups) {
    const orgName = orgs?.find((org) => org.id === orgId)?.name || "Your account";
    const { data: member } = await admin
      .from("org_members")
      .select("user_id")
      .eq("org_id", orgId)
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();

    let email: string | undefined;
    if (member?.user_id) {
      const { data: userData } = await admin.auth.admin.getUserById(
        member.user_id
      );
      email = userData?.user?.email || undefined;
    }

    if (!email) {
      failed++;
      continue;
    }

    const names = orgDevices.map((device) => device.name || "Unnamed screen");
    const emailResult = await sendEmail({
      to: email,
      subject: `AdScreen: ${names.length} screen${names.length === 1 ? "" : "s"} offline`,
      text: [
        `${orgName} has ${names.length} screen${names.length === 1 ? "" : "s"} that have not sent a heartbeat for more than 3 minutes:`,
        "",
        ...names.map((name) => `- ${name}`),
        "",
        "Open your AdScreen client portal to check connectivity and playback status.",
      ].join("\n"),
      html: [
        `<p><strong>${escapeHtml(orgName)}</strong> has ${names.length} screen${names.length === 1 ? "" : "s"} offline for more than 3 minutes:</p>`,
        `<ul>${names.map((name) => `<li>${escapeHtml(name)}</li>`).join("")}</ul>`,
        "<p>Open your AdScreen client portal to check connectivity and playback status.</p>",
      ].join(""),
    });

    if (emailResult.provider === "resend" && !emailResult.sent) {
      failed++;
      continue;
    }

    const { error: markError } = await admin
      .from("devices")
      .update({ offline_alert_sent_at: nowIso })
      .eq("org_id", orgId)
      .in(
        "id",
        orgDevices.map((device) => device.id)
      );

    if (markError) {
      failed++;
    } else {
      notified += orgDevices.length;
    }
  }

  return NextResponse.json({
    checked: devices?.length || 0,
    offline: offline.length,
    notified,
    failed,
  });
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
