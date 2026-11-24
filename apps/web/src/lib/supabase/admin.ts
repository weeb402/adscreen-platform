import { createClient } from "@supabase/supabase-js";

/**
 * Creates a Supabase client with the service role key for trusted server-only operations
 * (e.g. device pairing verification, heartbeat processing, credentials management).
 */
export function createAdminClient() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is required for server-only Supabase access.");
  }
  if (!serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for server-only Supabase access.");
  }
  if (anonKey && serviceRoleKey === anonKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must not be the public anon key.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
