"use server";

import { createClient } from "@/lib/supabase/server";

export async function getAllCommands() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data: member } = await supabase
    .from("organization_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return [];

  const { data: commands, error } = await supabase
    .from("device_commands")
    .select(`
      id,
      device_id,
      type,
      status,
      created_at,
      delivered_at,
      acked_at,
      result_message,
      devices!inner (
        id,
        name,
        org_id
      )
    `)
    .eq("devices.org_id", member.org_id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !commands) return [];

  return commands;
}
