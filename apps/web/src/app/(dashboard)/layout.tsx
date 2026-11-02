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
  const { data: member } = await supabase
    .from("org_members")
    .select("role, organizations(id, name, slug)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  // If user has no organization yet, provide sensible defaults
  const orgData = (member as { role: string; organizations: { id: string; name: string; slug: string } | null } | null)?.organizations;
  const orgName = orgData?.name || "Default Network";
  const role = member?.role || "owner";

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar userEmail={user.email || "Operator"} orgName={orgName} role={role} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar orgName={orgName} />
        <main className="flex-1 p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
