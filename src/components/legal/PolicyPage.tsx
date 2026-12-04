import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { POLICIES_ARE_DRAFT, policyLinks } from "@/lib/legal";
import { siteConfig } from "@/lib/site-config";
import { getSiteSettings } from "@/lib/settings-source";

export function policyMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    alternates: siteConfig.siteUrl ? { canonical: path } : undefined,
    ...(POLICIES_ARE_DRAFT ? { robots: { index: false, follow: true } } : {}),
  };
}

/** A business detail or decision that only the owner can supply. */
export function Confirm({ children }: { children: ReactNode }) {
  return (
    <mark className="bg-beige px-1 text-charcoal">[Owner to confirm: {children}]</mark>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl text-charcoal">{title}</h2>
      {children}
    </section>
  );
}

export function Points({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5">{children}</ul>;
}

/** Published contact details only; anything missing is marked rather than made up. */
async function StudioContact() {
  const settings = await getSiteSettings();
  return (
    <Section title="Contact us">
      <p>
        Use the <Link href="/contact" className="text-wine underline underline-offset-4">contact form</Link>
        {" "}to reach {settings.storeName}.
      </p>
      <Points>
        <li>E-mail: {settings.contactEmail || <Confirm>contact e-mail address</Confirm>}</li>
        <li>Phone: {settings.contactPhone || <Confirm>contact phone number</Confirm>}</li>
        <li>Address: {settings.businessAddress || <Confirm>business postal address</Confirm>}</li>
      </Points>
    </Section>
  );
}

export function PolicyPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="bg-ivory">
      <section className="border-b border-beige bg-ivory-soft py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Policies</p>
          <h1 className="mt-3 font-serif text-4xl text-charcoal sm:text-5xl">{title}</h1>
          <p className="mt-4 text-sm leading-relaxed text-charcoal-muted sm:text-base">{intro}</p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl space-y-10 px-4 py-12 text-sm leading-relaxed text-charcoal-muted sm:px-6">
        {POLICIES_ARE_DRAFT && (
          <p role="note" className="border border-wine/40 bg-ivory-soft px-4 py-3 text-wine">
            <strong>Draft, not yet in force.</strong> This wording is awaiting the owner&apos;s approval.
            Highlighted items still have to be confirmed.
          </p>
        )}
        {children}
        <StudioContact />
        <nav aria-label="Other policies" className="border-t border-beige pt-6">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {policyLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-wine underline underline-offset-4">{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
