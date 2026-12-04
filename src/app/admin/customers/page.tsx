import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { LoadError, NeedsMigration, Pager } from "@/components/admin/ListControls";
import { EmptyRow, fieldClass, formatDate, PageHeader, primaryBtn } from "@/components/admin/ui";
import { accountStatus, type CustomerRow } from "@/lib/customers";
import { isMissingSchema, pageCount, pageNumber, searchTerm, type Params } from "@/lib/listing";

const PAGE_SIZE = 25;

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = searchTerm(params.q);
  const page = pageNumber(params.page);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_customers", {
    p_search: q || null,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  const rows = (data ?? []) as CustomerRow[];
  const total = Number(rows[0]?.total_count ?? 0);

  return (
    <>
      <PageHeader eyebrow="Accounts" title="Customers" />
      {error ? (
        isMissingSchema(error) ? <NeedsMigration what="Customer management" /> : <LoadError />
      ) : (
        <>
          <form role="search" className="mb-6 flex flex-wrap gap-3">
            <label htmlFor="q" className="sr-only">Search customers</label>
            <input id="q" name="q" type="search" maxLength={80} defaultValue={q} placeholder="Name, e-mail or phone" className={`${fieldClass} max-w-sm`} />
            <button type="submit" className={primaryBtn}>Search</button>
          </form>
          {rows.length === 0 ? (
            <EmptyRow>{q || page > 1 ? "No customers match." : "No customer accounts yet."}</EmptyRow>
          ) : (
            <ul className="divide-y divide-beige border border-beige bg-white text-sm">
              {rows.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <Link href={`/admin/customers/${c.id}`} className="font-medium text-wine underline-offset-4 hover:underline">
                      {c.full_name || "Unnamed customer"}
                    </Link>
                    <p className="break-all text-xs text-charcoal-muted">{c.email}{c.phone ? ` · ${c.phone}` : ""}</p>
                  </div>
                  <p className="text-xs text-charcoal-muted">
                    Joined {formatDate(c.created_at)} · {accountStatus(c)} · {Number(c.order_count)} order{Number(c.order_count) === 1 ? "" : "s"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Pager path="/admin/customers" query={{ q }} page={page} pages={pageCount(total, PAGE_SIZE)} />
        </>
      )}
    </>
  );
}
