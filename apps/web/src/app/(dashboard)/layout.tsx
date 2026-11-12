import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdminUser } from "@/lib/auth/guards";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { TopBar } from "@/components/dashboard/TopBar";

const LEGACY_ORG_ROLES = new Set(["owner", "admin", "editor", "viewer"]);

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const isPlatformAdmin = isPlatformAdminUser(user);

  // Fetch the user's organization membership. Never auto-provision here: a
  // super_admin signing in must not accidentally create a personal org.
  const { data: member } = await supabase
    .from("org_members")
    .select("role, organizations(id, name, slug)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!member) {
    // Platform admins belong in /admin; client accounts without an org are
    // provisioned by a platform admin and should use /client.
    redirect(isPlatformAdmin ? "/admin" : "/client");
  }

  if (!LEGACY_ORG_ROLES.has(member.role)) {
    redirect(isPlatformAdmin ? "/admin" : "/client");
  }

  const orgRelation = (
    member as unknown as {
      role: string;
      organizations:
        | { id: string; name: string; slug: string }
        | { id: string; name: string; slug: string }[]
        | null;
    }
  ).organizations;
  const orgData = Array.isArray(orgRelation) ? orgRelation[0] || null : orgRelation;
  const orgName = orgData?.name || (isPlatformAdmin ? "Platform HQ" : "My Network");
  const role = member.role;

  return (
    <div className="min-h-screen flex bg-white text-neutral-900 selection:bg-red-100 selection:text-red-900 font-sans">
      <Sidebar userEmail={user.email || "Operator"} orgName={orgName} role={role} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar orgName={orgName} />
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
