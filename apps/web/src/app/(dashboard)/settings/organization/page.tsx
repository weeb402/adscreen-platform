import { createClient } from "@/lib/supabase/server";
import { Building, Shield } from "lucide-react";

export default async function OrganizationSettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: member } = await supabase
    .from("org_members")
    .select("role, organizations(*)")
    .eq("user_id", user?.id || "")
    .limit(1)
    .maybeSingle();

  const org = (member as { organizations: { id: string; name: string; slug: string; created_at: string } | null } | null)?.organizations;
  const role = member?.role || "viewer";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Organization Settings</h1>
        <p className="text-xs text-slate-500 font-medium mt-0.5">
          Manage your organization name, slug, and general tenancy parameters.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-5 border-b border-slate-100">
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-800">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">{org?.name || "Organization"}</h2>
            <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
              <span>Slug: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-800 font-mono text-[11px]">{org?.slug}</code></span>
              <span>•</span>
              <span className="capitalize font-medium text-emerald-700">Role: {role}</span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Organization ID</label>
            <input
              type="text"
              readOnly
              value={org?.id || ""}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-500 font-mono cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Registered Date</label>
            <input
              type="text"
              readOnly
              value={org?.created_at ? new Date(org.created_at).toLocaleDateString() : "Active"}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-500 cursor-not-allowed"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>Row Level Security (RLS) active on all tenant assets</span>
          </div>
        </div>
      </div>
    </div>
  );
}
