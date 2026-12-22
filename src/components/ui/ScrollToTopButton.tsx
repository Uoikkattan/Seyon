"use client";

import { useEffect, useState } from "react";

export function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => setVisible(window.scrollY > 520);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll to top"
      className="seyon-scroll-top fixed bottom-5 left-5 z-50 inline-flex h-11 w-11 items-center justify-center border border-beige bg-ivory/95 text-wine shadow-[0_12px_28px_-14px_rgba(36,32,32,.45)] transition-all duration-300 hover:-translate-y-1 hover:bg-wine hover:text-ivory sm:bottom-7 sm:left-7"
    >
      <span aria-hidden="true" className="text-lg">↑</span>
    </button>
  );
}
