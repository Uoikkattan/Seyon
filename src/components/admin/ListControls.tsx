import Link from "next/link";
import { EmptyRow, ghostBtn } from "@/components/admin/ui";
import { withQuery } from "@/lib/listing";

export function Pager({ path, query, page, pages }: { path: string; query: Record<string, string>; page: number; pages: number }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center gap-3 text-sm text-charcoal-muted">
      {page > 1 && <Link className={ghostBtn} href={withQuery(path, { ...query, page: page - 1 })}>Previous</Link>}
      <span>Page {page} of {pages}</span>
      {page < pages && <Link className={ghostBtn} href={withQuery(path, { ...query, page: page + 1 })}>Next</Link>}
    </nav>
  );
}

export function NeedsMigration({ what }: { what: string }) {
  return (
    <EmptyRow>
      {what} needs database migrations 12 and 13, which have not been applied to this Supabase project.
      See docs/DATABASE_MIGRATION_GUIDE.md.
    </EmptyRow>
  );
}

export function LoadError() {
  return (
    <p role="alert" className="border border-wine/40 bg-white px-4 py-3 text-sm text-wine">
      This list could not be loaded. Please refresh the page; if it keeps happening, check the server log.
    </p>
  );
}
