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

/** Fail-closed Owner Studio gate layered on top of the database admin role. */
export async function requireOwner(): Promise<SessionUser> {
  const user = await requireUser("/owner/products");
  // Intentionally fail closed until the final two-email allowlist is supplied.
  // This is server-only configuration; no role, id, cookie, or client value is trusted.
  const ownerEmails = (process.env.SEYON_OWNER_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const validAllowlist = ownerEmails.length === 2 &&
    new Set(ownerEmails).size === 2 &&
    ownerEmails.every((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  const matches = validAllowlist && ownerEmails.includes(user.email.toLowerCase());
  if (user.role !== "admin" || !matches) redirect("/account?notice=not-authorised");
  return user;
}
