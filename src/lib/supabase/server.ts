import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { requireSupabasePublicEnv } from "./env";

/**
 * Request-scoped server client. Acts as the signed-in user (RLS applies).
 * Reads cookies, so call it only from dynamic server code (inside Suspense),
 * Server Actions or Route Handlers.
 */
export async function createClient() {
  const { url, anonKey } = requireSupabasePublicEnv();
  // Auth reads the clock; declare this request-time work before it so Cache Components
  // never tries to evaluate it while prerendering.
  await connection();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component; the proxy refreshes the session.
        }
      },
    },
  });
}
