import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function inspect() {
  console.log("Connecting to Supabase:", url);
  const { data: orgs, error: orgErr } = await supabase.from("organizations").select("id, name, slug, created_at");
  if (orgErr) console.error("Org error:", orgErr);
  else console.log("Organizations (" + (orgs?.length || 0) + "):", orgs);

  const { data: users, error: userErr } = await supabase.auth.admin.listUsers();
  if (userErr) console.error("User error:", userErr);
  else console.log("Auth Users (" + (users?.users?.length || 0) + "):", users?.users?.map(u => ({ id: u.id, email: u.email, appRole: u.app_metadata?.role, meta: u.app_metadata })));

  const { data: devices } = await supabase.from("devices").select("id, name, org_id, status");
  console.log("Devices (" + (devices?.length || 0) + "):", devices);

  const { data: media } = await supabase.from("media_assets").select("id, title, org_id");
  console.log("Media assets (" + (media?.length || 0) + "):", media);

  const { data: commands } = await supabase.from("device_commands").select("id, type, status");
  console.log("Commands (" + (commands?.length || 0) + "):", commands);
}

inspect();
