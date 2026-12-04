import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { LoadError, Pager } from "@/components/admin/ListControls";
import { choice, one, pageCount, pageNumber, type Params } from "@/lib/listing";
import { createClient } from "@/lib/supabase/server";
import { EnquiryList } from "@/components/admin/EnquiryList";
import { Flash, ghostBtn, PageHeader, primaryBtn, statusLabel } from "@/components/admin/ui";

interface Row {
  id: string;
  name: string;
  contact: string;
  subject: string | null;
  message: string;
  status: string;
  admin_note: string | null;
  created_at: string;
}

const STATUSES = ["new", "replied", "closed"] as const;
const PAGE_SIZE = 20;

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function ContactEnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const saved = one(params.saved) || undefined;
  const error = one(params.error) || undefined;
  const status = choice(params.status, STATUSES);
  const page = pageNumber(params.page);
  const supabase = await createClient();
  let query = supabase
    .from("contact_enquiries")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  const { data, error: loadError, count } = await query.returns<Row[]>();

  const items = (data ?? []).map((r) => ({
    id: r.id,
    title: r.name,
    meta: r.contact,
    details: r.subject ? [{ label: "Subject", value: r.subject }] : [],
    message: r.message,
    status: r.status,
    adminNote: r.admin_note,
    createdAt: r.created_at,
  }));

  return (
    <>
      <PageHeader eyebrow="Enquiries" title="Contact messages" />
      <Flash saved={saved} error={error} />
      <nav aria-label="Message status" className="mb-6 flex flex-wrap gap-2">
        {["", ...STATUSES].map((s) => (
          <Link key={s || "all"} href={s ? `/admin/enquiries/contact?status=${s}` : "/admin/enquiries/contact"} aria-current={s === status ? "page" : undefined} className={s === status ? primaryBtn : ghostBtn}>
            {s ? statusLabel(s) : "All"}
          </Link>
        ))}
      </nav>
      {loadError ? (
        <LoadError />
      ) : (
        <>
          <EnquiryList kind="contact" items={items} statuses={[...STATUSES]} emptyText={status || page > 1 ? "No messages match." : "No contact messages yet."} />
          <Pager path="/admin/enquiries/contact" query={{ status }} page={page} pages={pageCount(count ?? 0, PAGE_SIZE)} />
        </>
      )}
    </>
  );
}
