import "server-only";

import { createClient } from "@supabase/supabase-js";
import { requireSupabaseServiceEnv } from "./service-env";

/**
 * Service-role client: BYPASSES Row Level Security. Server-only.
 * Only call it after `requireAdmin()` (or from trusted server jobs such as the
 * future payment webhook). Never pass its results straight to the client.
 */
export function createServiceClient() {
  const { url, serviceRoleKey } = requireSupabaseServiceEnv();
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
