import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { requireSupabasePublicEnv } from "./env";

/**
 * Cookie-less anonymous client for public catalogue reads. It never carries a
 * user session, so it is safe inside `"use cache"` functions. RLS limits it to
 * published products, active categories and approved content.
 */
export function createPublicClient() {
  const { url, anonKey } = requireSupabasePublicEnv();
  return createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
