import { createClient } from "@/lib/supabase/server";
import { Users, ShieldCheck, Mail } from "lucide-react";

export default async function MembersPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: currentMember } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user?.id || "")
    .limit(1)
    .maybeSingle();

  const orgId = currentMember?.org_id;

  // Fetch members
  const { data: members } = await supabase
    .from("org_members")
    .select("role, created_at, user_id, profiles(display_name)")
    .eq("org_id", orgId || "");

  const memberList = members || [];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Team & Roles</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Manage organization members, privilege levels, and administrative authority.
          </p>
        </div>

        <button
          disabled
          title="Team invitations require SMTP/Email integration"
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-sm opacity-50 cursor-not-allowed"
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Invite Member</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center gap-2.5">
          <Users className="w-4 h-4 text-slate-600" />
          <h2 className="text-sm font-bold text-slate-900">Active Members ({memberList.length})</h2>
        </div>

        <div className="divide-y divide-slate-100">
          {memberList.map((m) => (
            <div key={m.user_id} className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs uppercase">
                  {m.user_id.substring(0, 2)}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {(m.profiles as { display_name?: string } | null)?.display_name || (m.user_id === user?.id ? "Authorized Operator (You)" : `User ${m.user_id.substring(0, 8)}...`)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Joined: {new Date(m.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize bg-slate-100 text-slate-700 border border-slate-200">
                  <ShieldCheck className="w-3 h-3 text-slate-500" />
                  <span>{m.role}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
