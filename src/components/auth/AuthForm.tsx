"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  loginAction,
  registerAction,
  type AuthFormState,
} from "@/lib/auth/actions";

const inputClass =
  "w-full border border-beige bg-white px-4 py-3 text-sm text-charcoal outline-none transition-colors focus:border-wine focus-visible:ring-1 focus-visible:ring-wine";
const labelClass =
  "block text-[11px] font-medium uppercase tracking-[0.18em] text-charcoal";

export function AuthForm({
  mode,
  next,
}: {
  mode: "login" | "register";
  next?: string;
}) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(
    mode === "login" ? loginAction : registerAction,
    {}
  );
  const isLogin = mode === "login";

  return (
    <form action={action} className="space-y-5 border border-beige bg-white p-6 sm:p-8" noValidate>
      {isLogin && next ? <input type="hidden" name="next" value={next} /> : null}

      {!isLogin && (
        <div className="space-y-2">
          <label htmlFor="fullName" className={labelClass}>Full name</label>
          <input id="fullName" name="fullName" autoComplete="name" required className={inputClass} />
        </div>
      )}
      <div className="space-y-2">
        <label htmlFor="email" className={labelClass}>Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </div>
      <div className="space-y-2">
        <label htmlFor="password" className={labelClass}>Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          minLength={isLogin ? undefined : 8}
          required
          className={inputClass}
        />
      </div>
      {!isLogin && (
        <div className="space-y-2">
          <label htmlFor="confirmPassword" className={labelClass}>Confirm password</label>
          <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required className={inputClass} />
        </div>
      )}

      {isLogin && (
        <p className="text-right text-xs">
          <Link href="/forgot-password" className="text-wine underline underline-offset-4">
            Forgot your password?
          </Link>
        </p>
      )}

      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="border border-wine/30 bg-ivory-soft px-4 py-3 text-sm text-wine">
            {state.error}
          </p>
        )}
        {state.notice && (
          <p className="border border-beige bg-ivory-soft px-4 py-3 text-sm text-charcoal">
            {state.notice}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-wine px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
      >
        {pending ? "Please wait…" : isLogin ? "Sign In" : "Create Account"}
      </button>

      <p className="text-center text-xs text-charcoal-muted">
        {isLogin ? (
          <>
            New to SEYON?{" "}
            <Link href="/register" className="text-wine underline underline-offset-4">Create an account</Link>
          </>
        ) : (
          <>
            Already registered?{" "}
            <Link href="/login" className="text-wine underline underline-offset-4">Sign in</Link>
          </>
        )}
      </p>
    </form>
  );
}
