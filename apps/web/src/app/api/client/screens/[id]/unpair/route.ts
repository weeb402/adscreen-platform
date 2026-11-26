import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrganizationQuota } from "@/lib/db/quotas";
import { logAuditEvent } from "@/lib/db/saas-store";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Unpairs a standee screen by deleting its device row (scoped to the signed-in
 * client's organization). Credentials, pairing codes, commands, fallback
 * playlist assignments, and campaign assignments cascade with it, which frees
 * the screen quota immediately. The device's next poll returns 401 and
 * `{ "unpaired": true }`, so the Android player wipes its enrollment and shows
 * the pairing screen again.
 */
export async function POST(_request: NextRequest, { params }: RouteContext) {
  const { id: deviceId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (memberError) {
    return NextResponse.json(
      { error: `Organization lookup failed: ${memberError.message}` },
      { status: 500 }
    );
  }

  if (!member?.org_id) {
    return NextResponse.json({ error: "Organization not found." }, { status: 403 });
  }

  const admin = createAdminClient();

  // IDOR protection: only delete a device that belongs to this organization.
  const { data: device, error: readError } = await admin
    .from("devices")
    .select("id, name, org_id, status")
    .eq("id", deviceId)
    .eq("org_id", member.org_id)
    .maybeSingle();

  if (readError) {
    return NextResponse.json({ error: readError.message }, { status: 500 });
  }

  if (!device) {
    return NextResponse.json(
      { error: "Screen not found or permission denied." },
      { status: 404 }
    );
  }

  const { error: deleteError } = await admin
    .from("devices")
    .delete()
    .eq("id", deviceId)
    .eq("org_id", member.org_id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  const [usageResult, quota] = await Promise.all([
    admin
      .from("devices")
      .select("id", { count: "exact", head: true })
      .eq("org_id", member.org_id)
      .neq("status", "revoked"),
    getOrganizationQuota(member.org_id),
  ]);

  if (usageResult.error) {
    return NextResponse.json(
      { error: `Screen count lookup failed: ${usageResult.error.message}` },
      { status: 500 }
    );
  }

  const screensRemaining = usageResult.count ?? 0;

  await logAuditEvent({
    orgId: member.org_id,
    actorEmail: user.email || "client",
    action: "device_unpaired",
    entityType: "device",
    entityId: deviceId,
    metadata: {
      deviceName: device.name,
      previousStatus: device.status,
      screensRemaining,
    },
  });

  revalidatePath("/client");

  return NextResponse.json({
    success: true,
    unpaired: true,
    deviceId,
    screensRemaining,
    screenLimit: quota?.maxScreens ?? null,
  });
}
