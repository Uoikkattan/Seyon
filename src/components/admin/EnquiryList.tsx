import { updateEnquiryAction } from "@/app/admin/actions";
import { EmptyRow, fieldClass, formatDate, ghostBtn, statusLabel } from "@/components/admin/ui";

export interface EnquiryView {
  id: string;
  title: string;
  meta: string;
  details: { label: string; value: string }[];
  message: string;
  status: string;
  adminNote: string | null;
  createdAt: string;
  /** Short-lived signed link to a private reference photo. */
  imageUrl?: string | null;
  imageMissing?: boolean;
  whatsappUrl?: string | null;
}

export function EnquiryList({
  kind,
  items,
  statuses,
  emptyText,
}: {
  kind: "custom" | "contact";
  items: EnquiryView[];
  statuses: string[];
  emptyText: string;
}) {
  if (items.length === 0) return <EmptyRow>{emptyText}</EmptyRow>;
  return (
    <ul className="space-y-4">
      {items.map((e) => (
        <li key={e.id} className="border border-beige bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-serif text-xl text-charcoal">{e.title}</p>
              <p className="text-xs text-charcoal-muted">{e.meta}</p>
            </div>
            <p className="text-xs text-charcoal-muted">{formatDate(e.createdAt)}</p>
          </div>
          {e.details.length > 0 && (
            <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {e.details.map((d) => (
                <div key={d.label} className="flex gap-2">
                  <dt className="text-charcoal-muted">{d.label}:</dt>
                  <dd className="text-charcoal">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">{e.message}</p>
          {e.imageUrl && (
            <a href={e.imageUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.imageUrl} alt={`Reference photo for ${e.title}`} className="h-32 w-32 border border-beige object-cover" />
              <span className="mt-1 block text-xs text-wine underline underline-offset-4">Open reference photo</span>
            </a>
          )}
          {e.imageMissing && <p role="alert" className="mt-3 text-xs text-wine">The reference photo could not be opened.</p>}
          {e.whatsappUrl && (
            <p className="mt-3">
              <a href={e.whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-wine underline underline-offset-4">Reply on WhatsApp ↗</a>
            </p>
          )}
          <form action={updateEnquiryAction} className="mt-4 grid gap-3 sm:grid-cols-[200px_1fr_auto] sm:items-end">
            <input type="hidden" name="id" value={e.id} />
            <input type="hidden" name="kind" value={kind} />
            <div>
              <label htmlFor={`st-${e.id}`} className="sr-only">Status</label>
              <select id={`st-${e.id}`} name="status" defaultValue={e.status} className={fieldClass}>
                {statuses.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`note-${e.id}`} className="sr-only">Internal note</label>
              <input id={`note-${e.id}`} name="adminNote" maxLength={2000} placeholder="Internal note (not shown to customer)" defaultValue={e.adminNote ?? ""} className={fieldClass} />
            </div>
            <button type="submit" className={ghostBtn}>Save</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
