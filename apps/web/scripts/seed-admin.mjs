import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

// Load .env.local if present
const envFiles = [".env.local", "../../.env.local", "../.env.local"];
for (const f of envFiles) {
  if (fs.existsSync(f)) {
    const lines = fs.readFileSync(f, "utf8").split("\n");
    for (const l of lines) {
      const match = l.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let val = (match[2] || "").trim();
        if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
        if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
        process.env[key] = val;
      }
    }
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const adminPassword = (process.env.ADMIN_PASSWORD || "").trim();
const adminName = (process.env.ADMIN_NAME || "Platform Administrator").trim();

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
  process.exit(1);
}
if (!adminEmail || !adminPassword) {
  console.error("Missing ADMIN_EMAIL or ADMIN_PASSWORD in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

async function seedAdmin() {
  console.log("=== SEEDING SUPER ADMIN ACCOUNT ===");
  console.log("Target Email:", adminEmail);
  console.log("Connecting to:", url);

  const { data: usersData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) {
    throw new Error(`Failed to list users: ${listErr.message}`);
  }

  let adminUser = usersData?.users?.find((u) => u.email?.toLowerCase() === adminEmail);

  if (adminUser) {
    console.log(`Found existing user for ${adminEmail} (${adminUser.id}). Updating to Super Admin...`);
    const { data: updated, error: updateErr } = await supabase.auth.admin.updateUserById(adminUser.id, {
      password: adminPassword,
      email_confirm: true,
      app_metadata: {
        role: "super_admin",
        status: "active",
      },
      user_metadata: {
        full_name: adminName,
        email: adminEmail,
      },
    });
    if (updateErr) throw updateErr;
    adminUser = updated.user;
  } else {
    console.log(`Creating new Super Admin user ${adminEmail}...`);
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      app_metadata: {
        role: "super_admin",
        status: "active",
      },
      user_metadata: {
        full_name: adminName,
        email: adminEmail,
      },
    });
    if (createErr) throw createErr;
    adminUser = created.user;
  }

  if (!adminUser) {
    throw new Error("Could not create or find admin user");
  }

  // Ensure Master Organization exists
  let { data: org } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("slug", "adscreen-hq")
    .maybeSingle();

  if (!org) {
    const { data: newOrg, error: orgErr } = await supabase
      .from("organizations")
      .insert({
        name: "AdScreen Platform HQ",
        slug: "adscreen-hq",
      })
      .select()
      .single();

    if (orgErr) {
      console.warn("HQ Organization notice:", orgErr.message);
    }
    org = newOrg;
  }

  if (org) {
    const { data: member } = await supabase
      .from("org_members")
      .select("*")
      .eq("org_id", org.id)
      .eq("user_id", adminUser.id)
      .maybeSingle();

    if (!member) {
      await supabase.from("org_members").insert({
        org_id: org.id,
        user_id: adminUser.id,
        role: "owner",
      });
    }
  }

  console.log("==================================================");
  console.log("SUPER ADMIN SEED SUCCESSFUL!");
  console.log("Super Admin Email:   ", adminEmail);
  console.log("Super Admin Role:    super_admin");
  console.log("==================================================");
}

seedAdmin().catch((err) => {
  console.error("Seed admin error:", err);
  process.exit(1);
});
