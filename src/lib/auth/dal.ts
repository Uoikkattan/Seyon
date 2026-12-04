import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/safe-next";

export { safeNextPath };

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: "customer" | "admin";
}

/**
 * Verified current user, or null. Uses auth.getUser(), which validates the JWT
 * with the Supabase Auth server. The role is read from the `profiles` table
 * (server-side, through RLS) — never from cookies, headers or client input.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, phone, role")
    .eq("id", user.id)
    .maybeSingle();

  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profile?.full_name ?? "",
    phone: profile?.phone ?? "",
    role: profile?.role === "admin" ? "admin" : "customer",
  };
}

export async function requireUser(next = "/account"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Throws a redirect unless the verified user holds the admin role in the DB. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (user.role !== "admin") redirect("/account?notice=not-authorised");
  return user;
}
