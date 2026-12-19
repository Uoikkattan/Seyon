import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { requireAdmin } from "@/lib/auth/dal";
import { logoutAction } from "@/lib/auth/actions";
import { isSupabaseConfigured } from "@/lib/supabase/env";

// Every admin page is rendered per request behind the sign-in check, so navigations
// here are allowed to wait on the server (opts out of instant-navigation validation).
export const instant = false;

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/enquiries/custom-stitching", label: "Custom Stitching" },
  { href: "/admin/enquiries/contact", label: "Contact Enquiries" },
];

async function AdminShell({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <h1 className="font-serif text-3xl text-charcoal">Admin unavailable</h1>
        <p className="mt-3 text-sm text-charcoal-muted">
          Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in
          .env.local (see .env.example), then run the SQL in
          supabase/migrations.
        </p>
      </div>
    );
  }
  // Authorisation gate: verified user + DB-stored admin role, else redirect.
  const admin = await requireAdmin();

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[220px_1fr] lg:px-8">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-wine">SEYON Admin</p>
        <p className="mt-1 truncate text-xs text-charcoal-muted">{admin.email}</p>
        <nav aria-label="Admin" className="mt-5 flex flex-wrap gap-2 lg:flex-col lg:gap-0 lg:border-l lg:border-beige">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="border border-beige bg-white px-3 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal transition-colors hover:text-wine lg:border-0 lg:bg-transparent lg:px-4 lg:py-2.5"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <form action={logoutAction} className="mt-5">
          <button type="submit" className="cursor-pointer text-[11px] uppercase tracking-[0.18em] text-charcoal-muted underline underline-offset-4 hover:text-wine">
            Sign out
          </button>
        </form>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[70vh] bg-[#f1eadf]">
      <Suspense fallback={<p className="px-6 py-20 text-sm text-charcoal-muted">Loading admin…</p>}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </div>
  );
}
