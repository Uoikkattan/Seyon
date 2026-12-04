import type { Metadata } from "next";
import { Suspense } from "react";
import type { CustomerAddress } from "@/components/account/AddressesSection";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { requireUser } from "@/lib/auth/dal";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

async function CheckoutContent() {
  if (!isSupabaseConfigured()) {
    return (
      <p className="border border-beige bg-ivory-soft px-4 py-3 text-sm text-charcoal-muted">
        Checkout is disabled until Supabase is configured (see .env.example).
      </p>
    );
  }

  const user = await requireUser("/checkout");
  const supabase = await createClient();
  const { data: addresses } = await supabase
    .from("customer_addresses")
    .select("*")
    .eq("user_id", user.id)
    .order("is_default", { ascending: false })
    .order("created_at")
    .returns<CustomerAddress[]>();

  return (
    <CheckoutClient
      user={{
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
      }}
      savedAddresses={addresses ?? []}
    />
  );
}

export default function CheckoutPage() {
  return (
    <div className="bg-ivory py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
          SEYON Checkout
        </p>
        <h1 className="mb-8 mt-3 font-serif text-4xl text-charcoal">
          Delivery &amp; Order Review
        </h1>
        <Suspense
          fallback={
            <p className="text-sm text-charcoal-muted">Loading checkout…</p>
          }
        >
          <CheckoutContent />
        </Suspense>
      </div>
    </div>
  );
}
