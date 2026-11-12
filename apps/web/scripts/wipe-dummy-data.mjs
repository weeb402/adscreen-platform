import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://uddfiozewkjhkdoarutp.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "sb_secret_otX3PiZD_4j4fzaqEmFjGA_WZ0faKmf";
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function wipeDummyData() {
  console.log("=== ADSCREEN PLATFORM: PURGING ALL FAKE & DUMMY DATA ===");
  console.log("Connected to Supabase:", url);

  // 1. Delete all commands, events, pairing codes, credentials, device pin policies
  console.log("Cleaning device commands and events...");
  await supabase.from("device_commands").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("device_events").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("pairing_codes").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("device_credentials").delete().neq("device_id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("device_pin_policies").delete().neq("device_id", "00000000-0000-0000-0000-000000000000");

  // 2. Delete all devices
  console.log("Cleaning test devices...");
  await supabase.from("devices").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  // 3. Delete all campaigns, playlist items, playlists, media assets
  console.log("Cleaning campaigns, playlists, media assets...");
  await supabase.from("campaign_assignments").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("campaigns").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("playlist_items").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("playlists").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("media_assets").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  // 4. Delete device groups
  await supabase.from("device_groups").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  // 5. Clean audit logs
  await supabase.from("audit_log").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  // 6. Delete org members
  await supabase.from("org_members").delete().neq("org_id", "00000000-0000-0000-0000-000000000000");

  // 7. Delete organizations
  await supabase.from("organizations").delete().neq("id", "00000000-0000-0000-0000-000000000000");

const preserveAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  console.log("Cleaning auth users...");
  const { data: usersData } = await supabase.auth.admin.listUsers();
  if (usersData && usersData.users) {
    for (const u of usersData.users) {
      if (!preserveAdminEmail || u.email?.toLowerCase() !== preserveAdminEmail) {
        console.log(`Deleting dummy user: ${u.id}`);
        await supabase.auth.admin.deleteUser(u.id);
      } else {
        console.log(`Preserving Super Admin: ${u.id}`);
      }
    }
  }

  console.log("=== ZERO DUMMY DATA PURGE COMPLETE ===");
}

wipeDummyData().catch(console.error);
