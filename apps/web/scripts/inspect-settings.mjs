import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://uddfiozewkjhkdoarutp.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "sb_secret_otX3PiZD_4j4fzaqEmFjGA_WZ0faKmf";
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function inspectSettings() {
  const { data, error } = await supabase.from("app_settings").select("*");
  console.log("app_settings:", error ? error.message : data);
}

inspectSettings();
