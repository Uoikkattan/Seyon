import type { ReactNode } from "react";

export const fieldClass =
  "w-full border border-beige bg-white px-3 py-2.5 text-sm text-charcoal outline-none transition-colors focus:border-wine focus-visible:ring-1 focus-visible:ring-wine";
export const labelClass =
  "mb-1.5 block text-[10px] font-medium uppercase tracking-[0.2em] text-charcoal";
export const primaryBtn =
  "cursor-pointer bg-wine px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-wine-deep";
export const ghostBtn =
  "cursor-pointer border border-beige bg-white px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-wine hover:text-wine";
export const dangerBtn =
  "cursor-pointer border border-wine/40 bg-white px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-wine transition-colors hover:bg-wine hover:text-ivory";

export function PageHeader({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-beige pb-5">
      <div>
        <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-wine">{eyebrow}</p>
        <h1 className="mt-1 font-serif text-3xl text-charcoal sm:text-4xl">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function Flash({ saved, error }: { saved?: string; error?: string }) {
  if (!saved && !error) return null;
  return (
    <div
      role={error ? "alert" : "status"}
      className={`mb-6 border px-4 py-3 text-sm ${
        error ? "border-wine/40 bg-white text-wine" : "border-beige bg-ivory-soft text-charcoal"
      }`}
    >
      {error ? error : saved === "1" || saved === "created" ? "Saved." : `Done: ${saved}.`}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-charcoal-muted">{hint}</p>}
    </div>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return (
    <div className="border border-dashed border-beige bg-white px-6 py-10 text-center text-sm text-charcoal-muted">
      {children}
    </div>
  );
}

export function formatDate(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

export const statusLabel = (s: string) =>
  s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
