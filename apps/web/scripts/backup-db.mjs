import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function backup() {
  const backupDir = path.resolve("backup");
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFile = path.join(backupDir, `db_backup_${timestamp}.json`);

  console.log("Starting backup to:", backupFile);

  const tables = [
    "organizations",
    "org_members",
    "devices",
    "device_credentials",
    "pairing_codes",
    "device_pin_policies",
    "media_assets",
    "playlists",
    "playlist_items",
    "campaigns",
    "campaign_assignments",
    "device_commands",
    "device_events",
    "audit_log",
  ];

  const backupData = {
    timestamp: new Date().toISOString(),
    supabaseUrl: url,
    tables: {},
  };

  for (const table of tables) {
    const { data, error } = await supabase.from(table).select("*");
    if (error) {
      console.warn(`Warning reading table ${table}:`, error.message);
      backupData.tables[table] = { error: error.message };
    } else {
      console.log(`Backed up ${table}: ${data?.length || 0} rows`);
      backupData.tables[table] = data || [];
    }
  }

  const { data: users, error: userErr } = await supabase.auth.admin.listUsers();
  if (userErr) {
    console.warn("Warning reading auth users:", userErr.message);
    backupData.auth_users = { error: userErr.message };
  } else {
    console.log(`Backed up auth.users: ${users?.users?.length || 0} users`);
    backupData.auth_users = users?.users || [];
  }

  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), "utf8");
  console.log("Backup complete! File written to:", backupFile);
}

backup();
