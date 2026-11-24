import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getAdminPlatformMetrics,
  getAdminClientsList,
  getAdminAllScreensList,
  getAdminAuditLogs,
} from "@/lib/db/saas-store";
import { AdminPortalDashboard } from "@/components/admin/AdminPortalDashboard";

export const metadata = {
  title: "Super Admin Portal | AdScreen Platform",
  robots: "noindex, nofollow",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?portal=admin");
  }

  const appRole =
    typeof user.app_metadata?.role === "string" ? user.app_metadata.role : null;
  const isSuperAdmin = appRole === "super_admin" || appRole === "admin";

  if (!isSuperAdmin) {
    redirect("/client?error=Access+denied.+Super+Admin+Portal+is+restricted+to+platform+administrators.");
  }

  // Fetch real data exclusively from the database
  const [metrics, clients, screens, auditLogs] = await Promise.all([
    getAdminPlatformMetrics(),
    getAdminClientsList(),
    getAdminAllScreensList(),
    getAdminAuditLogs(100),
  ]);

  return (
    <AdminPortalDashboard
      metrics={metrics}
      initialClients={clients}
      initialScreens={screens}
      initialAuditLogs={auditLogs}
      adminEmail=""
    />
  );
}
