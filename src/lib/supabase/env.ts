/**
 * Supabase environment validation.
 *
 * NEXT_PUBLIC_* values must be referenced as literal `process.env.NAME`
 * expressions so Next.js can inline them into the browser bundle.
 * The service-role key lives in ./service-env.ts (server-only) and is never
 * imported from here.
 */

export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export class SupabaseEnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseEnvError";
  }
}

function validate(url: string | undefined, anonKey: string | undefined) {
  const problems: string[] = [];
  const cleanUrl = url?.trim() ?? "";
  const cleanKey = anonKey?.trim() ?? "";

  if (!cleanUrl) {
    problems.push("NEXT_PUBLIC_SUPABASE_URL is not set");
  } else {
    try {
      const parsed = new URL(cleanUrl);
      const local =
        parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      if (parsed.protocol !== "https:" && !local) {
        problems.push("NEXT_PUBLIC_SUPABASE_URL must use https");
      }
    } catch {
      problems.push("NEXT_PUBLIC_SUPABASE_URL is not a valid URL");
    }
  }
  if (!cleanKey) {
    problems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set");
  } else if (cleanKey.length < 20) {
    problems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY looks too short to be valid");
  }

  return { problems, url: cleanUrl, anonKey: cleanKey };
}

/** Returns the validated public env, or null when Supabase is not configured. */
export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const { problems, url, anonKey } = validate(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  return problems.length === 0 ? { url, anonKey } : null;
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicEnv() !== null;
}

/** Like getSupabasePublicEnv but throws a descriptive error. */
export function requireSupabasePublicEnv(): SupabasePublicEnv {
  const { problems, url, anonKey } = validate(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  if (problems.length > 0) {
    throw new SupabaseEnvError(
      `Supabase is not configured: ${problems.join("; ")}. See .env.example.`
    );
  }
  return { url, anonKey };
}
