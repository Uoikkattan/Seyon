import "server-only";

import { SupabaseEnvError, requireSupabasePublicEnv } from "./env";

/** Service-role credentials. `server-only` makes any client import a build error. */
export function requireSupabaseServiceEnv() {
  const { url } = requireSupabasePublicEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (serviceRoleKey.length < 20) {
    throw new SupabaseEnvError(
      "SUPABASE_SERVICE_ROLE_KEY is not set (server-side only). See .env.example."
    );
  }
  return { url, serviceRoleKey };
}
