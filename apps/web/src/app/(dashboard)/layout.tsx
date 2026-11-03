import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { TopBar } from "@/components/dashboard/TopBar";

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

  // Fetch the user's active organization membership
  let { data: member } = await supabase
    .from("org_members")
    .select("role, organizations(id, name, slug)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  // If user has no organization yet (e.g. freshly verified email after signup), auto-provision
  if (!member) {
    const rawOrgName = (user.user_metadata?.org_name as string)?.trim() || "DH Infotech";
    const orgSlug =
      rawOrgName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "my-organization";

    await supabase.rpc("create_organization_for_user", {
      org_name: rawOrgName,
      org_slug: `${orgSlug}-${Math.random().toString(36).substring(2, 6)}`,
    });

    const refetched = await supabase
      .from("org_members")
      .select("role, organizations(id, name, slug)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    member = refetched.data;
  }

  const orgData = (member as { role: string; organizations: { id: string; name: string; slug: string } | null } | null)?.organizations;
  const orgName = orgData?.name || "DH Infotech";
  const role = member?.role || "owner";

  return (
    <div className="min-h-screen flex bg-ivory-100 text-stone-900 selection:bg-coral-100 selection:text-coral-900">
      <Sidebar userEmail={user.email || "Operator"} orgName={orgName} role={role} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar orgName={orgName} />
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
