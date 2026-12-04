"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    // Only the opaque digest is logged: no messages, stack traces or user data.
    const digest = (error as { digest?: string } | null)?.digest ?? "n/a";
    console.error(`[seyon] page error, digest=${digest}`);
  }, [error]);

  return (
    <div className="bg-ivory py-24">
      <div role="alert" className="mx-auto max-w-xl px-4 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Something went wrong</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">We could not load this page.</h1>
        <p className="mt-4 text-sm text-charcoal-muted">
          Please try again. If you were paying for an order, check My Account before paying again.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button type="button" onClick={() => retry()} className="cursor-pointer bg-wine px-6 py-3 text-xs font-medium uppercase tracking-[0.22em] text-ivory hover:bg-wine-deep">
            Try again
          </button>
          <Link href="/" className="border border-charcoal/25 bg-white px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-charcoal hover:border-wine hover:text-wine">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
