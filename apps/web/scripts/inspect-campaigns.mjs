import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function inspectCampaigns() {
  const { data: c, error: cErr } = await supabase.from("campaigns").select("*");
  console.log("campaigns:", cErr ? cErr.message : c);
  const { data: ca, error: caErr } = await supabase.from("campaign_assignments").select("*");
  console.log("campaign_assignments:", caErr ? caErr.message : ca);
  const { data: pl, error: plErr } = await supabase.from("playlists").select("*");
  console.log("playlists:", plErr ? plErr.message : pl);
  const { data: pli, error: pliErr } = await supabase.from("playlist_items").select("*");
  console.log("playlist_items:", pliErr ? pliErr.message : pli);
}

inspectCampaigns();
