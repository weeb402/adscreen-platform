import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getAdminPlatformMetrics,
  getAdminClientsList,
  getAdminAllScreensList,
  getAdminAuditLogs,
  type QueryIssue,
} from "@/lib/db/saas-store";
import { AdminPortalDashboard } from "@/components/admin/AdminPortalDashboard";

export const metadata = {
  title: "Super Admin Portal | AdScreen Platform",
  robots: "noindex, nofollow",
};

export const dynamic = "force-dynamic";

function DiagnosticBanner({ issues }: { issues: QueryIssue[] }) {
  if (issues.length === 0) return null;

  return (
    <div
      role="alert"
      className="mx-auto mb-6 max-w-[1600px] rounded-2xl border border-red-500/40 bg-red-950/50 p-4 text-red-100"
    >
      <p className="text-sm font-bold uppercase tracking-wider text-red-300">
        Admin data query error
      </p>
      <div className="mt-3 space-y-3">
        {issues.map((issue, index) => (
          <div
            key={`${issue.source}-${issue.code}-${index}`}
            className="rounded-xl border border-red-500/25 bg-black/25 p-3"
          >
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
  const [metricsResult, clientsResult, screensResult, auditResult] = await Promise.all([
    getAdminPlatformMetrics(),
    getAdminClientsList(),
    getAdminAllScreensList(),
    getAdminAuditLogs(100),
  ]);

  const issues = [
    ...metricsResult.issues,
    ...clientsResult.issues,
    ...screensResult.issues,
    ...auditResult.issues,
  ];

  return (
    <>
      <DiagnosticBanner issues={issues} />
      <AdminPortalDashboard
        metrics={metricsResult.metrics}
        initialClients={clientsResult.clients}
        initialScreens={screensResult.screens}
        initialAuditLogs={auditResult.logs}
        adminEmail=""
      />
    </>
  );
}
