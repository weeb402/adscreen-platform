import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://uddfiozewkjhkdoarutp.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "sb_secret_otX3PiZD_4j4fzaqEmFjGA_WZ0faKmf";
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function inspectSchema() {
  const tables = ["organizations", "devices", "media_assets", "pairing_codes", "device_commands", "audit_log", "playback_logs"];
  for (const t of tables) {
    const { data, error } = await supabase.from(t).select("*").limit(1);
    if (error) {
      console.log(`Table ${t} error:`, error.message);
    } else {
      console.log(`Table ${t} sample keys:`, data && data[0] ? Object.keys(data[0]) : "Empty table");
    }
  }
}

inspectSchema();
