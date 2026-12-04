import Link from "next/link";
import { moderateReviewAction } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { LoadError, NeedsMigration, Pager } from "@/components/admin/ListControls";
import { dangerBtn, EmptyRow, Flash, formatDate, ghostBtn, PageHeader, primaryBtn, statusLabel } from "@/components/admin/ui";
import { choice, isMissingSchema, one, pageCount, pageNumber, REVIEW_STATES, type Params } from "@/lib/listing";

interface Row {
  id: string; rating: number; title: string | null; body: string | null; moderation_status: string;
  author_name: string; verified_purchase: boolean; created_at: string;
  products: { name: string; slug: string } | null;
  profiles: { full_name: string | null } | null;
  user_id: string;
}
const PAGE_SIZE = 20;

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin();
  const params = await searchParams;
  const state = choice(params.state, REVIEW_STATES) || "pending";
  const page = pageNumber(params.page);
  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("reviews")
    .select("id, rating, title, body, moderation_status, author_name, verified_purchase, created_at, user_id, products(name, slug), profiles!reviews_user_id_fkey(full_name)", { count: "exact" })
    .eq("moderation_status", state)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    .returns<Row[]>();

  return (
    <>
      <PageHeader eyebrow="Community" title="Reviews" />
      <Flash saved={one(params.saved) || undefined} error={one(params.error) || undefined} />
      <nav aria-label="Review status" className="mb-6 flex flex-wrap gap-2">
        {REVIEW_STATES.map((s) => (
          <Link key={s} href={`/admin/reviews?state=${s}`} aria-current={s === state ? "page" : undefined} className={s === state ? primaryBtn : ghostBtn}>
            {statusLabel(s)}
          </Link>
        ))}
      </nav>
      {error ? (
        isMissingSchema(error) ? <NeedsMigration what="Review moderation" /> : <LoadError />
      ) : (data ?? []).length === 0 ? (
        <EmptyRow>No {state} reviews.</EmptyRow>
      ) : (
        <ul className="space-y-4">
          {data!.map((r) => (
            <li key={r.id} className="border border-beige bg-white p-5">
              <p className="font-serif text-xl text-charcoal">{r.products?.name ?? "Removed product"}</p>
              <p className="text-xs text-charcoal-muted">
                {r.rating} of 5 · <Link href={`/admin/customers/${r.user_id}`} className="underline underline-offset-4">{r.profiles?.full_name || "Customer"}</Link>
                {" · "}{formatDate(r.created_at)}{r.verified_purchase ? " · Verified purchase" : ""}
              </p>
              {r.title && <p className="mt-3 font-medium text-charcoal">{r.title}</p>}
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-charcoal">{r.body || "No written comment."}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {(["approved", "rejected"] as const).filter((s) => s !== r.moderation_status).map((s) => (
                  <form key={s} action={moderateReviewAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="decision" value={s} />
                    <input type="hidden" name="state" value={state} />
                    <button type="submit" className={s === "approved" ? primaryBtn : dangerBtn}>{s === "approved" ? "Approve" : "Reject"}</button>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!error && <Pager path="/admin/reviews" query={{ state }} page={page} pages={pageCount(count ?? 0, PAGE_SIZE)} />}
    </>
  );
}
