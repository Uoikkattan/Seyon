import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { safeNextPath } from "@/lib/auth/dal";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import Image from "next/image";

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
    <div className="bg-ivory py-10 sm:py-16">
      <div className="mx-auto grid max-w-5xl gap-10 px-4 sm:px-6 lg:grid-cols-[.9fr_1.1fr] lg:items-stretch lg:px-8">
        <div className="relative hidden min-h-[560px] overflow-hidden bg-wine lg:block">
          <Image src="/images/products/seyon-turquoise-embroidered-saree.jpeg" alt="SEYON embroidered saree detail" fill sizes="40vw" className="object-cover opacity-80" />
          <div className="absolute inset-x-8 bottom-8 border-t border-ivory/50 pt-4 text-ivory"><p className="text-[10px] uppercase tracking-[.24em] text-gold-soft">The SEYON Sewing Lab</p><p className="mt-3 font-serif text-4xl leading-none">A wardrobe shaped around you.</p></div>
        </div>
        <div className="self-center px-1 lg:px-8">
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
    </div>
  );
}
