import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv } from "./env";

/**
 * Refreshes the Supabase session cookie and returns the verified user.
 * Used by proxy.ts only for *optimistic* redirects. Real authorisation happens
 * in the data-access layer (src/lib/auth/dal.ts) and in RLS.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = getSupabasePublicEnv();
  if (!env) return { response, user: null, configured: false as const };

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // getUser() validates the token with the Auth server (unlike getSession()).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user, configured: true as const, getResponse: () => response };
}
