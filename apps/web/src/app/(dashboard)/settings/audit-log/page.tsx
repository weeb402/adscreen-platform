import { createClient } from "@/lib/supabase/server";
import { ShieldAlert, FileText } from "lucide-react";

export default async function AuditLogPage() {
  const supabase = await createClient();

  const { data: logs } = await supabase
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  const auditLogs = logs || [];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Security Audit Trail</h1>
        <p className="text-xs text-slate-500 font-medium mt-0.5">
          Immutable event log of security operations, role updates, recovery authorizations, and kiosk transitions.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-slate-600" />
          <h2 className="text-sm font-bold text-slate-900">Recent Security Events ({auditLogs.length})</h2>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-xs font-semibold text-slate-800">No Audit Events Logged</div>
            <p className="text-xs text-slate-400 mt-0.5">
              Administrative actions (PIN updates, recovery codes, remote overrides) will be recorded here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-[11px] text-slate-700">
                      {log.action}
                    </span>
                    <span className="text-slate-500 text-[11px]">on {log.entity_type}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Timestamp: {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 font-mono">
                  {log.actor_user_id ? `Actor: ${log.actor_user_id.substring(0, 8)}...` : "System / Trigger"}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
