"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordResetAction, updatePasswordAction, type AuthFormState } from "@/lib/auth/actions";

const inputClass =
  "w-full border border-beige bg-white px-4 py-3 text-sm text-charcoal outline-none transition-colors focus:border-wine focus-visible:ring-1 focus-visible:ring-wine";
const labelClass = "block text-[11px] font-medium uppercase tracking-[0.18em] text-charcoal";
const buttonClass =
  "w-full cursor-pointer bg-wine px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep disabled:cursor-not-allowed disabled:opacity-60";

function Messages({ state }: { state: AuthFormState }) {
  return (
    <div aria-live="polite">
      {state.error && (
        <p role="alert" className="border border-wine/30 bg-ivory-soft px-4 py-3 text-sm text-wine">{state.error}</p>
      )}
      {state.notice && (
        <p className="border border-beige bg-ivory-soft px-4 py-3 text-sm text-charcoal">{state.notice}</p>
      )}
    </div>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(requestPasswordResetAction, {});
  return (
    <form action={action} noValidate className="space-y-5 border border-beige bg-white p-6 sm:p-8">
      <div className="space-y-2">
        <label htmlFor="email" className={labelClass}>Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </div>
      <Messages state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Please wait…" : "Send reset link"}
      </button>
      <p className="text-center text-xs text-charcoal-muted">
        <Link href="/login" className="text-wine underline underline-offset-4">Back to sign in</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(updatePasswordAction, {});
  return (
    <form action={action} noValidate className="space-y-5 border border-beige bg-white p-6 sm:p-8">
      <div className="space-y-2">
        <label htmlFor="password" className={labelClass}>New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className={inputClass} />
      </div>
      <div className="space-y-2">
        <label htmlFor="confirmPassword" className={labelClass}>Confirm new password</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required className={inputClass} />
      </div>
      <Messages state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Please wait…" : "Save new password"}
      </button>
    </form>
  );
}
