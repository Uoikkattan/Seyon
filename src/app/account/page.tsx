import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/dal";
import { logoutAction } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { cancelOrderAction, updateProfileAction } from "@/app/account/actions";
import { AddressesSection, type CustomerAddress } from "@/components/account/AddressesSection";
import { CancelOrderButton } from "@/components/account/CancelOrderButton";
import { Field, fieldClass, Flash, formatDate, ghostBtn, primaryBtn, statusLabel } from "@/components/admin/ui";

export const metadata: Metadata = {
  title: "My Account",
  robots: { index: false, follow: false },
};

interface Order {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
}

async function AccountContent({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; notice?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <p className="border border-beige bg-ivory-soft px-4 py-3 text-sm text-charcoal-muted">
        Accounts are disabled until Supabase is configured (see .env.example).
      </p>
    );
  }
  const user = await requireUser();
  const { saved, error, notice } = await searchParams;
  const supabase = await createClient();
  const [{ data: addresses }, { data: orders }] = await Promise.all([
    supabase.from("customer_addresses").select("*").order("created_at").returns<CustomerAddress[]>(),
    supabase.from("orders").select("id, order_number, status, created_at").order("created_at", { ascending: false }).limit(20).returns<Order[]>(),
  ]);

  return (
    <div className="space-y-10">
      <Flash
        saved={saved}
        error={error ?? (notice === "not-authorised" ? "That area is for SEYON administrators only." : undefined)}
      />

      <section className="border border-beige bg-white p-6">
        <h2 className="font-serif text-2xl text-charcoal">Profile</h2>
        <p className="mt-1 text-xs text-charcoal-muted">{user.email}</p>
        <form action={updateProfileAction} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="fullName">
            <input id="fullName" name="fullName" required defaultValue={user.fullName} maxLength={120} className={fieldClass} />
          </Field>
          <Field label="Phone" htmlFor="phone">
            <input id="phone" name="phone" defaultValue={user.phone} maxLength={20} className={fieldClass} />
          </Field>
          <div className="sm:col-span-2">
            <button type="submit" className={primaryBtn}>Save profile</button>
          </div>
        </form>
      </section>

      <AddressesSection addresses={addresses ?? []} saved={saved} />

      <section className="border border-beige bg-white p-6">
        <h2 className="font-serif text-2xl text-charcoal">Orders</h2>
        {(orders ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-charcoal-muted">
            No orders yet. Browse our collections to place your first order.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-beige text-sm">
            {(orders ?? []).map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <Link href={`/account/orders/${o.id}`} className="font-medium text-charcoal underline underline-offset-4 hover:text-wine">
                    {o.order_number}
                  </Link>
                  <span className="ml-3 text-charcoal-muted">
                    {statusLabel(o.status)} · {formatDate(o.created_at)}
                  </span>
                </div>
                {o.status === "pending" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/checkout/pay/${o.id}`}
                      className="bg-wine px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-wine-deep"
                    >
                      Pay now
                    </Link>
                    <form action={cancelOrderAction}>
                      <input type="hidden" name="id" value={o.id} />
                      <CancelOrderButton orderNumber={o.order_number} />
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        {user.role === "admin" && (
          <Link href="/admin" className={primaryBtn}>Open admin dashboard</Link>
        )}
        <form action={logoutAction}>
          <button type="submit" className={ghostBtn}>Sign out</button>
        </form>
      </div>
    </div>
  );
}

export default function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; notice?: string }>;
}) {
  return (
    <div className="bg-ivory py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Your SEYON account</p>
        <h1 className="mb-8 mt-3 font-serif text-4xl text-charcoal">My account</h1>
        <Suspense fallback={<p className="text-sm text-charcoal-muted">Loading your account…</p>}>
          <AccountContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
