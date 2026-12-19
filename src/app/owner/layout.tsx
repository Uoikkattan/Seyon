import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { requireOwner } from "@/lib/auth/dal";
import { logoutAction } from "@/lib/auth/actions";

export const instant = false;
export const metadata: Metadata = { title: "Owner Product Studio", robots: { index: false, follow: false } };

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const owner = await requireOwner();
  return <div className="min-h-[calc(100vh-5rem)] bg-ivory-soft"><div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10">
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-beige pb-5"><div><p className="text-[10px] font-medium uppercase tracking-[0.32em] text-wine">SEYON / Private</p><p className="mt-1 font-serif text-2xl text-charcoal">Owner Product Studio</p></div><div className="flex items-center gap-4 text-[11px] uppercase tracking-[0.16em] text-charcoal-muted"><Link href="/owner/products" className="hover:text-wine">Products</Link><Link href="/collections" className="hover:text-wine">View shop</Link><span className="hidden sm:inline">{owner.email}</span><form action={logoutAction}><button className="hover:text-wine" type="submit">Sign out</button></form></div></header>
    {children}
  </div></div>;
}
