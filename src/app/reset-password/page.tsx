import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/PasswordForms";
import { getSessionUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Choose a New Password", robots: { index: false, follow: false } };

async function ResetBody() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <p className="border border-beige bg-white px-5 py-4 text-sm text-charcoal">
        This page opens from the link in a password reset email.{" "}
        <Link href="/forgot-password" className="text-wine underline underline-offset-4">Request a new link</Link>.
      </p>
    );
  }
  return <ResetPasswordForm />;
}

export default function ResetPasswordPage() {
  return (
    <div className="bg-ivory py-14 sm:py-20">
      <div className="mx-auto max-w-md px-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Your SEYON account</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">Choose a new password</h1>
        <div className="mt-8">
          <Suspense fallback={<p className="text-sm text-charcoal-muted">Checking your link…</p>}>
            <ResetBody />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
