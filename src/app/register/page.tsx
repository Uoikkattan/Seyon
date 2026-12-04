import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/AuthForm";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Create Account",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <div className="bg-ivory py-14 sm:py-20">
      <div className="mx-auto max-w-md px-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Your SEYON account</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">Create an account</h1>
        {!isSupabaseConfigured() && (
          <p className="mt-4 border border-beige bg-ivory-soft px-4 py-3 text-xs text-charcoal-muted">
            Accounts are disabled until Supabase environment variables are set (see .env.example).
          </p>
        )}
        <div className="mt-8">
          <AuthForm mode="register" />
        </div>
      </div>
    </div>
  );
}
