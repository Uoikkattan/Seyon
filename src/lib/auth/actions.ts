"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/dal";
import { TOO_MANY_REQUESTS, withinLimit } from "@/lib/request-limits";
import { siteConfig } from "@/lib/site-config";

export interface AuthFormState {
  error?: string;
  notice?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const NOT_CONFIGURED: AuthFormState = {
  error:
    "Accounts are not available yet: Supabase has not been configured for this site.",
};

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(formData.get("next"));

  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address." };
  if (!password) return { error: "Please enter your password." };

  if (!(await withinLimit("login", email))) return { error: TOO_MANY_REQUESTS };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Supabase reports this only after the password has been checked.
    if (error.code === "email_not_confirmed") {
      return { error: "Please confirm your email address first, using the link we sent you." };
    }
    return { error: "Incorrect email or password." };
  }

  redirect(next);
}

export async function registerAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (fullName.length < 2 || fullName.length > 120)
    return { error: "Please enter your full name." };
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address." };
  if (password.length < 8)
    return { error: "Password must be at least 8 characters." };
  if (password !== confirm) return { error: "Passwords do not match." };

  if (!(await withinLimit("register"))) return { error: TOO_MANY_REQUESTS };

  const supabase = await createClient();
  // Only full_name is sent as metadata; the DB trigger always assigns the
  // 'customer' role regardless of anything supplied here.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      ...(siteConfig.siteUrl ? { emailRedirectTo: `${siteConfig.siteUrl}/auth/confirm` } : {}),
    },
  });
  if (error) {
    // Never echo provider messages: they can reveal whether an address is registered.
    if (error.code === "weak_password") return { error: "Please choose a stronger password." };
    if (error.status === 429) return { error: TOO_MANY_REQUESTS };
    return { error: "We could not create the account. Please check your details and try again." };
  }

  if (data.session) redirect("/account");
  return {
    notice:
      "Account created. Please check your email to confirm your address, then sign in.",
  };
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}

const RESET_SENT =
  "If an account exists for that address, a password reset link has been sent to it.";

/** Always answers the same way, so it cannot be used to discover who has an account. */
export async function requestPasswordResetAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address." };
  // The link target comes only from configuration, never from the request's Host header.
  if (!siteConfig.siteUrl) {
    return { error: "Password reset is not available yet. Please contact SEYON." };
  }
  if (!(await withinLimit("passwordReset"))) return { error: TOO_MANY_REQUESTS };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteConfig.siteUrl}/auth/confirm?next=/reset-password`,
  });
  if (error?.status === 429) return { error: TOO_MANY_REQUESTS };
  if (error) console.error(`[auth] password reset request failed, code=${error.code ?? "unknown"}`);
  return { notice: RESET_SENT };
}

/** Sets a new password for the session established by the emailed reset link. */
export async function updatePasswordAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password !== confirm) return { error: "Passwords do not match." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "This reset link has expired. Please request a new one." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "Please choose a password you have not used before." };
    if (error.code === "weak_password") return { error: "Please choose a stronger password." };
    return { error: "We could not update your password. Please request a new link." };
  }
  redirect("/account?saved=password+updated");
}
