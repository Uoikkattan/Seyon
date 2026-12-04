"use client";

import { useState } from "react";
import Link from "next/link";
import { buildWhatsAppUrl, siteConfig } from "@/lib/site-config";

export function FloatingWhatsAppButton() {
  const [infoOpen, setInfoOpen] = useState(false);
  const whatsappUrl = buildWhatsAppUrl();

  const icon = (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
    >
      <path
        d="M12 3.25a8.75 8.75 0 0 0-7.55 13.17L3.5 20.5l4.2-.93A8.75 8.75 0 1 0 12 3.25Z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M9.3 8.85c-.22-.48-.45-.49-.66-.5h-.56c-.2 0-.52.08-.79.38-.27.3-1.03 1-.99 2.45.03 1.44 1.07 2.83 1.22 3.02.15.2 2.07 3.3 5.1 4.49 2.52.99 3.04.8 3.59.75.55-.05 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35-.3-.15-1.77-.87-2.05-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.47-2.4-1.48-.89-.79-1.48-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.65-1.6-.9-2.18Z"
        fill="currentColor"
      />
    </svg>
  );

  if (whatsappUrl) {
    return (
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Enquire with SEYON Threadline Designs on WhatsApp"
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 rounded-full border border-beige/35 bg-wine px-4 py-3 text-ivory shadow-[0_14px_34px_-12px_rgba(36,32,32,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-wine-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine sm:bottom-7 sm:right-7 sm:px-5"
      >
        {icon}
        <span className="hidden text-[11px] font-medium uppercase tracking-[0.18em] sm:inline">
          WhatsApp Lab
        </span>
      </a>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 sm:bottom-7 sm:right-7">
      {infoOpen && (
        <div
          role="dialog"
          aria-label="WhatsApp enquiry configuration"
          className="mb-3 w-72 border border-beige bg-ivory-soft p-4 text-charcoal shadow-[0_18px_40px_-16px_rgba(36,32,32,0.3)] animate-seyon-fade-up"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-wine">
              WhatsApp Concierge
            </p>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              aria-label="Close WhatsApp concierge note"
              className="text-charcoal-muted hover:text-charcoal cursor-pointer"
            >
              ×
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-charcoal-muted">
            Direct WhatsApp chat activates automatically once{" "}
            <code className="rounded bg-beige/50 px-1 py-0.5 text-[11px] text-charcoal">
              NEXT_PUBLIC_WHATSAPP_NUMBER
            </code>{" "}
            is configured.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3 pt-1">
            <a
              href={siteConfig.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-wine underline underline-offset-4"
            >
              {siteConfig.instagramHandle}
            </a>
            <Link
              href="/contact"
              onClick={() => setInfoOpen(false)}
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-charcoal hover:text-wine"
            >
              Contact Page →
            </Link>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setInfoOpen((prev) => !prev)}
        aria-expanded={infoOpen}
        aria-label="WhatsApp Sewing Lab enquiry"
        className="inline-flex items-center gap-2.5 rounded-full border border-beige/35 bg-wine px-4 py-3 text-ivory shadow-[0_14px_34px_-12px_rgba(36,32,32,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-wine-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine sm:px-5 cursor-pointer"
      >
        {icon}
        <span className="hidden text-[11px] font-medium uppercase tracking-[0.18em] sm:inline">
          WhatsApp Lab
        </span>
      </button>
    </div>
  );
}
