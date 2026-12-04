"use client";

import { useState } from "react";
import Link from "next/link";
import { useSettings } from "@/context/SettingsContext";

export function AnnouncementBar() {
  const [dismissed, setDismissed] = useState(false);

  const settings = useSettings();

  if (dismissed || !settings.announcementEnabled || !settings.announcementText) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Boutique announcement"
      className="relative bg-wine text-ivory border-b border-wine-deep/50"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 text-[11px] sm:px-6 lg:px-8 sm:text-xs">
        <div className="hidden md:flex items-center gap-2 text-beige/85 tracking-[0.18em] uppercase">
          <span className="inline-block h-1 w-1 rounded-full bg-beige/70" />
          <span>Sewing Lab</span>
        </div>

        <p className="flex-1 text-center font-sans tracking-[0.14em] uppercase text-ivory/95 truncate">
          {settings.announcementText}
        </p>

        <div className="flex items-center gap-4 shrink-0">
          <Link
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 text-[11px] tracking-[0.16em] uppercase text-beige hover:text-white transition-colors"
          >
            <span>{settings.instagramHandle}</span>
          </Link>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss announcement"
            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-beige/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="h-3 w-3"
            >
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
