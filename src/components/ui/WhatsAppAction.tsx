"use client";

import { useState } from "react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { useSettings } from "@/context/SettingsContext";

export function WhatsAppAction({
  message,
  buttonLabel,
  actionNote = "Opening WhatsApp prepares this pre-filled message; sending it is your action.",
  variant = "outline",
}: {
  message: string;
  buttonLabel: string;
  actionNote?: string;
  variant?: "primary" | "outline";
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const settings = useSettings();
  const url = buildWhatsAppUrl(message, settings.whatsappNumber);

  const btnClass =
    variant === "primary"
      ? "flex w-full items-center justify-center gap-2 bg-wine px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep cursor-pointer"
      : "flex w-full items-center justify-center gap-2 border border-wine bg-ivory-soft px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-wine transition-colors hover:bg-wine hover:text-ivory cursor-pointer";

  if (url) {
    return (
      <div className="space-y-1.5">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={btnClass}
        >
          <span>{buttonLabel}</span>
          <span aria-hidden="true">↗</span>
        </a>
        {actionNote && (
          <p className="text-[11px] leading-relaxed text-charcoal-muted">
            {actionNote}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setPreviewOpen((prev) => !prev)}
        className={btnClass}
      >
        <span>{buttonLabel} (Preview)</span>
      </button>
      {previewOpen && (
        <div className="border border-beige bg-white p-4 text-xs space-y-2.5">
          <p className="font-medium text-wine">
            WhatsApp chat is not available yet. Copy your message and send it to us on Instagram.
          </p>
          <pre className="whitespace-pre-wrap border border-beige bg-ivory-soft p-3 font-sans text-xs text-charcoal">
            {message}
          </pre>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(message).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="border border-beige bg-ivory-soft px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal hover:border-wine hover:text-wine cursor-pointer"
            >
              {copied ? "Copied" : "Copy message"}
            </button>
            {actionNote && (
              <p className="text-[11px] text-charcoal-muted">{actionNote}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
