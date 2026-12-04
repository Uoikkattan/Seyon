import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/PasswordForms";

export const metadata: Metadata = { title: "Reset Password", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="bg-ivory py-14 sm:py-20">
      <div className="mx-auto max-w-md px-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Your SEYON account</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">Forgot your password?</h1>
        <p className="mt-3 text-sm text-charcoal-muted">Enter your email and we will send you a link to choose a new one.</p>
        <div className="mt-8"><ForgotPasswordForm /></div>
      </div>
    </div>
  );
}
