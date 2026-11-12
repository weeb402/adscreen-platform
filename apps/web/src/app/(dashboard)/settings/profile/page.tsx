import { createClient } from "@/lib/supabase/server";
import { UserCircle, Shield, Key } from "lucide-react";

export default async function ProfileSettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user?.id || "")
    .maybeSingle();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">User Profile</h1>
        <p className="text-xs text-slate-500 font-medium mt-0.5">
          Manage your personal credentials, identity, and security preferences.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-5 border-b border-slate-100">
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-800">
            <UserCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">{profile?.display_name || "Authorized Operator"}</h2>
            <p className="text-xs text-slate-500 mt-0.5">Active Authenticated Session</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">User ID</label>
            <input
              type="text"
              readOnly
              value={user?.id || ""}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-500 font-mono cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Role</label>
            <input
              type="text"
              readOnly
              value={(user?.user_metadata?.role as string) || "operator"}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-500 uppercase font-mono cursor-not-allowed"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>Authenticated session active</span>
          </div>

          <div className="flex items-center gap-1.5 text-slate-400">
            <Key className="w-3.5 h-3.5" />
            <span>Password managed via Supabase Auth</span>
          </div>
        </div>
      </div>
    </div>
  );
}
