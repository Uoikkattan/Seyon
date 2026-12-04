import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { safeNextPath } from "@/lib/auth/dal";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Sign In",
  robots: { index: false, follow: false },
};

async function LoginBody({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  const { next, notice } = await searchParams;
  return (
    <>
      {notice === "link-invalid" && (
        <p role="alert" className="mb-4 border border-wine/30 bg-ivory-soft px-4 py-3 text-sm text-wine">
          That email link is invalid or has expired. Please sign in, or request a new link.
        </p>
      )}
      <AuthForm mode="login" next={safeNextPath(next)} />
    </>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; notice?: string }>;
}) {
  return (
    <div className="bg-ivory py-14 sm:py-20">
      <div className="mx-auto max-w-md px-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Your SEYON account</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">Welcome back</h1>
        {!isSupabaseConfigured() && (
          <p className="mt-4 border border-beige bg-ivory-soft px-4 py-3 text-xs text-charcoal-muted">
            Accounts are disabled until Supabase environment variables are set (see .env.example).
          </p>
        )}
        <div className="mt-8">
          <Suspense fallback={null}>
            <LoginBody searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
