"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SeyonLogo } from "@/components/brand/SeyonLogo";
import { useCart } from "@/context/CartContext";
import { navigationLinks } from "@/lib/site-config";
import { useSettings } from "@/context/SettingsContext";
import { logoUrl } from "@/lib/site-settings-schema";

const leftNavLinks = navigationLinks.slice(0, 3);
const rightNavLinks = navigationLinks.slice(3);

export function Header() {
  const pathname = usePathname();
  const { totalQuantity } = useCart();
  const settings = useSettings();
  const logo = { logoSrc: logoUrl(settings.logoPath), name: settings.storeName };
  const [openForPathname, setOpenForPathname] = useState<string | null>(null);
  const mobileOpen = openForPathname === pathname;

  const closeMobileMenu = () => setOpenForPathname(null);
  const toggleMobileMenu = () =>
    setOpenForPathname((prev) => (prev === pathname ? null : pathname));

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenForPathname(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname?.startsWith(href);
  };
  const bagLabel = `Shopping Bag (${totalQuantity} ${totalQuantity === 1 ? "item" : "items"})`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-beige bg-ivory/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Desktop Editorial 3-Column Header */}
          <div className="hidden lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4 xl:gap-8 lg:py-4">
            {/* Left Navigation */}
            <nav aria-label="Primary left navigation" className="flex items-center gap-4 xl:gap-7">
              {leftNavLinks.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative py-1 text-[11px] font-medium uppercase tracking-[0.2em] transition-colors duration-300 ${
                      active
                        ? "text-wine"
                        : "text-charcoal/80 hover:text-wine"
                    }`}
                  >
                    {item.label}
                    <span
                      className={`absolute inset-x-0 -bottom-0.5 h-px bg-wine transition-transform duration-300 origin-left ${
                        active ? "scale-x-100" : "scale-x-0"
                      }`}
                    />
                  </Link>
                );
              })}
            </nav>

            {/* Center Brand Monogram & Wordmark */}
            <div className="flex justify-center">
              <SeyonLogo {...logo} variant="dark" size="md" />
            </div>

            {/* Right Navigation & Boutique Actions */}
            <div className="flex items-center justify-end gap-3 xl:gap-7">
              <nav aria-label="Primary right navigation" className="flex items-center gap-4 xl:gap-7">
                {rightNavLinks.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`relative py-1 text-[11px] font-medium uppercase tracking-[0.2em] transition-colors duration-300 ${
                        active
                          ? "text-wine"
                          : "text-charcoal/80 hover:text-wine"
                      }`}
                    >
                      {item.label}
                      <span
                        className={`absolute inset-x-0 -bottom-0.5 h-px bg-wine transition-transform duration-300 origin-left ${
                          active ? "scale-x-100" : "scale-x-0"
                        }`}
                      />
                    </Link>
                  );
                })}
              </nav>

              <span className="hidden h-4 w-px xl:block bg-beige" aria-hidden="true" />

              <div className="flex items-center gap-3 xl:gap-4">
                <Link
                  href="/collections"
                  aria-label="Search designs"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-beige bg-ivory-soft text-charcoal transition-colors hover:border-wine hover:text-wine"
                >
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4">
                    <circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth="1.4" />
                    <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </Link>

                <Link
                  href="/custom-stitching"
                  className="inline-flex items-center border border-wine/35 bg-white/70 px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-wine transition-all duration-300 hover:border-wine hover:bg-wine hover:text-ivory"
                >
                  Book Stitching
                </Link>

                <Link
                  href="/account"
                  className="text-[10px] font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:text-wine"
                >
                  Account
                </Link>

                <Link
                  href="/cart"
                  aria-label={bagLabel}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-beige bg-ivory-soft text-charcoal transition-colors hover:border-wine hover:text-wine"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className="h-4 w-4"
                  >
                    <path
                      d="M6.5 8.5h11l1 11.5h-13l1-11.5Z"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>
                  {totalQuantity > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-wine px-1 text-[9px] font-semibold text-ivory">
                      {totalQuantity}
                    </span>
                  )}
                </Link>
              </div>
            </div>
          </div>

          {/* Mobile & Tablet Header */}
          <div className="flex items-center justify-between py-3.5 lg:hidden">
            <button
              type="button"
              onClick={toggleMobileMenu}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-beige bg-ivory-soft text-charcoal transition-colors hover:border-wine hover:text-wine cursor-pointer"
            >
              {mobileOpen ? (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
                  <path
                    d="M4 7h16M4 12h16M4 17h11"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>

            <SeyonLogo {...logo} variant="dark" size="sm" />

            <Link
              href="/cart"
              aria-label={bagLabel}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-beige bg-ivory-soft text-charcoal transition-colors hover:border-wine hover:text-wine"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4">
                <path
                  d="M6.5 8.5h11l1 11.5h-13l1-11.5Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
              {totalQuantity > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-wine px-1 text-[9px] font-semibold text-ivory">
                  {totalQuantity}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Opaque Full-Screen Mobile Drawer rendered outside backdrop-blur header */}
      {mobileOpen && (
        <div
          id="mobile-navigation-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-[#F7F2E9] text-charcoal lg:hidden"
        >
          <div className="flex items-center justify-between border-b border-beige px-4 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={closeMobileMenu}
              aria-label="Close navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-beige bg-ivory-soft text-charcoal transition-colors hover:border-wine hover:text-wine cursor-pointer"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <SeyonLogo {...logo} variant="dark" size="sm" />

            <Link
              href="/cart"
              onClick={closeMobileMenu}
              aria-label={bagLabel}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-beige bg-ivory-soft text-charcoal transition-colors hover:border-wine hover:text-wine"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4">
                <path
                  d="M6.5 8.5h11l1 11.5h-13l1-11.5Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
              {totalQuantity > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-wine px-1 text-[9px] font-semibold text-ivory">
                  {totalQuantity}
                </span>
              )}
            </Link>
          </div>

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-8 px-6 py-8">
            <form action="/collections" role="search" className="flex gap-2">
              <label htmlFor="mobile-search" className="sr-only">Search designs</label>
              <input id="mobile-search" name="q" type="search" maxLength={80} placeholder="Search designs" className="w-full border border-beige bg-white px-4 py-2.5 text-sm" />
              <button type="submit" className="bg-wine px-4 text-xs font-medium uppercase tracking-[0.18em] text-ivory">Search</button>
            </form>

            <nav aria-label="Mobile primary navigation" className="flex flex-col divide-y divide-beige">
              {navigationLinks.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMobileMenu}
                    className={`flex items-center justify-between py-4 font-serif text-2xl transition-colors ${
                      active ? "text-wine font-medium" : "text-charcoal hover:text-wine"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="text-xs font-sans uppercase tracking-[0.2em] text-charcoal-muted">
                      {active ? "Active" : "→"}
                    </span>
                  </Link>
                );
              })}
            </nav>

            <div className="space-y-4 border-t border-beige pt-6 pb-4">
              <Link
                href="/custom-stitching"
                onClick={closeMobileMenu}
                className="flex w-full items-center justify-center bg-wine px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep"
              >
                Discover Custom Stitching
              </Link>
              <Link
                href="/account"
                onClick={closeMobileMenu}
                className="flex w-full items-center justify-center border border-beige px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-charcoal transition-colors hover:border-wine hover:text-wine"
              >
                My Account
              </Link>

              <div className="flex items-center justify-between text-xs text-charcoal-muted pt-2">
                <span className="uppercase tracking-[0.16em]">Sewing Lab</span>
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-wine underline underline-offset-4"
                >
                  {settings.instagramHandle}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
