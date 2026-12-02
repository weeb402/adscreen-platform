import { redirect } from "next/navigation";
import { existsSync } from "node:fs";
import path from "node:path";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getClientPortalData,
  toQueryIssue,
  type ClientOrgRow,
  type ClientPortalUser,
  type QueryIssue,
} from "@/lib/db/saas-store";
import { ClientPortalDashboard } from "@/components/client/ClientPortalDashboard";
import { isR2UploadEnabled } from "@/lib/media/limits";

export const metadata = {
  title: "Client Portal | AdScreen Platform",
  description: "Pair Standees, Select Displays, Upload Ads, and Run Campaigns Instantly",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
type AdminSupabase = ReturnType<typeof createAdminClient>;

async function loadOrgById(
  admin: AdminSupabase,
  orgId: string,
  issues: QueryIssue[],
  source: string
): Promise<ClientOrgRow | null> {
  const { data, error } = await admin
    .from("organizations")
    .select("*")
    .eq("id", orgId)
    .maybeSingle();

  if (error) {
    issues.push(toQueryIssue(source, error));
    return null;
  }

  return (data as ClientOrgRow | null) ?? null;
}

/**
 * Resolve the single authorized organization from all supported sources.
 * org_members is authoritative; app_metadata.org_id and organizations.owner_id
 * are fallbacks for legacy accounts. Every query error is recorded and shown.
 */
async function resolveClientOrganization(
  supabase: ServerSupabase,
  user: ClientPortalUser,
  issues: QueryIssue[]
): Promise<ClientOrgRow | null> {
  const admin = createAdminClient();
  const attempted = new Set<string>();

  const { data: member, error: memberError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) {
    issues.push(toQueryIssue("org_members", memberError));
  }

  if (member?.org_id) {
    attempted.add(member.org_id);
    const org = await loadOrgById(admin, member.org_id, issues, "organizations.member");
    if (org) return org;
  }

  const metadataOrgId =
    typeof user.app_metadata?.org_id === "string"
      ? user.app_metadata.org_id.trim()
      : "";

  if (metadataOrgId && !attempted.has(metadataOrgId)) {
    attempted.add(metadataOrgId);
    const org = await loadOrgById(
      admin,
      metadataOrgId,
      issues,
      "organizations.app_metadata.org_id"
    );
    if (org) return org;
  }

  const { data: ownedOrg, error: ownerError } = await admin
    .from("organizations")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (ownerError) {
    issues.push(toQueryIssue("organizations.owner_id", ownerError));
  } else if (ownedOrg && !attempted.has(ownedOrg.id as string)) {
    return ownedOrg as ClientOrgRow;
  }

  return null;
}

function DiagnosticBanner({ issues }: { issues: QueryIssue[] }) {
  if (issues.length === 0) return null;

  return (
    <div
      role="alert"
      className="mb-6 rounded-2xl border border-red-500/40 bg-red-950/50 p-4 text-red-100"
    >
      <p className="text-sm font-bold uppercase tracking-wider text-red-300">
        Client data query error
      </p>
      <p className="mt-1 text-xs text-red-200/80">
        Paired screens may be unavailable until the issue below is resolved. Do not
        treat an empty list as an unpaired account.
      </p>
      <div className="mt-3 space-y-3">
        {issues.map((issue, index) => (
          <div key={`${issue.source}-${issue.code}-${index}`} className="rounded-xl border border-red-500/25 bg-black/25 p-3">
            <p className="text-xs font-bold text-red-200">
              {issue.source} · <code className="font-mono">{issue.code}</code>
            </p>
            <p className="mt-1 text-sm break-words">{issue.message}</p>
            <p className="mt-1 text-xs text-red-200/75">
              Hint: {issue.hint || "none provided"}
              {issue.details ? ` · Details: ${issue.details}` : ""}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function ClientPage(props: {
  searchParams: Promise<{ preview?: string; error?: string }>;
}) {
  const searchParams = await props.searchParams;
  const isPreview = searchParams.preview === "true";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?portal=client");
  }

  const appRole =
    typeof user.app_metadata?.role === "string" ? user.app_metadata.role : null;
  const isSuperAdmin = appRole === "super_admin" || appRole === "admin";

  const issues: QueryIssue[] = [];
  const org = await resolveClientOrganization(supabase, user, issues);

  if (!org) {
    return (
      <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center p-6 text-white text-center font-sans">
        <div className="w-full max-w-xl text-left">
          <DiagnosticBanner issues={issues} />
          <div className="text-center">
            <h1 className="text-xl font-bold mb-2">No Client Organization Linked</h1>
            <p className="text-xs text-neutral-400 max-w-sm mx-auto mb-6">
              Your account is not associated with an active commercial client profile. Please contact your platform administrator.
            </p>
            <a href="/login" className="px-5 py-2.5 bg-red-600 rounded-full text-xs font-bold">
              Return to Sign In
            </a>
          </div>
        </div>
      </div>
    );
  }

  const data = await getClientPortalData({ user, org });
  const allIssues = [...issues, ...data.issues];

  if ("error" in data) {
    return (
      <main className="min-h-screen bg-neutral-950 p-6 font-sans text-white">
        <div className="mx-auto max-w-3xl">
          <h1 className="mb-4 text-xl font-bold">Client screens could not be loaded</h1>
          <DiagnosticBanner issues={allIssues} />
        </div>
      </main>
    );
  }

  const hasTutorialVideo = existsSync(
    path.join(process.cwd(), "public", "tutorials", "adscreen-tutorial.mp4")
  );

  return (
    <>
      <div className="mx-auto max-w-[1600px] px-4 pt-4 sm:px-6">
        <DiagnosticBanner issues={allIssues} />
      </div>
      <ClientPortalDashboard
        clientOrg={data.clientOrg}
        devices={data.devices}
        mediaItems={data.mediaItems}
        clientEmail={user.email || ""}
        isPreview={isSuperAdmin && isPreview}
        hasTutorialVideo={hasTutorialVideo}
        r2UploadEnabled={isR2UploadEnabled()}
      />
    </>
  );
}
