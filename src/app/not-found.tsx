import Link from "next/link";

export default function NotFound() {
  return (
    <div className="bg-ivory py-24">
      <div className="mx-auto max-w-xl px-4 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">404</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">This page could not be found.</h1>
        <p className="mt-4 text-sm text-charcoal-muted">
          The design or page you were looking for may have moved or is no longer available.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/collections" className="bg-wine px-6 py-3 text-xs font-medium uppercase tracking-[0.22em] text-ivory hover:bg-wine-deep">
            Explore Collections
          </Link>
          <Link href="/" className="border border-charcoal/25 bg-white px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-charcoal hover:border-wine hover:text-wine">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
