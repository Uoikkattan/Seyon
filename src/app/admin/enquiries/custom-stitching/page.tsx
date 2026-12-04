import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { EnquiryList } from "@/components/admin/EnquiryList";
import { LoadError, Pager } from "@/components/admin/ListControls";
import { Flash, ghostBtn, PageHeader, primaryBtn, statusLabel } from "@/components/admin/ui";
import { choice, one, pageCount, pageNumber, type Params } from "@/lib/listing";
import { REFERENCE_BUCKET } from "@/lib/reference-image";

interface Row {
  id: string;
  full_name: string;
  whatsapp_number: string;
  clothing_category: string;
  design_description: string;
  preferred_size: string | null;
  measurements: string | null;
  preferred_color: string | null;
  required_date: string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  reference_image_path?: string | null;
}

const STATUSES = ["new", "contacted", "quoted", "in_progress", "completed", "closed"] as const;
const PAGE_SIZE = 20;

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function CustomEnquiriesPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin();
  const params = await searchParams;
  const status = choice(params.status, STATUSES);
  const page = pageNumber(params.page);
  const supabase = await createClient();
  let query = supabase
    .from("custom_stitching_enquiries")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  const { data, error, count } = await query.returns<Row[]>();
  const rows = data ?? [];

  // Private photos: signed with the admin's own session (storage policy: admins only).
  const paths = rows.map((r) => r.reference_image_path).filter((p): p is string => Boolean(p));
  const signed = new Map<string, string>();
  if (paths.length) {
    const res = await supabase.storage.from(REFERENCE_BUCKET).createSignedUrls(paths, 60 * 10);
    for (const item of res.data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
  }

  const items = rows.map((r) => {
    const digits = r.whatsapp_number.replace(/\D/g, "");
    return {
      id: r.id,
      title: `${r.full_name} — ${r.clothing_category}`,
      meta: `WhatsApp ${r.whatsapp_number}`,
      details: [
        r.preferred_size && { label: "Size", value: r.preferred_size },
        r.preferred_color && { label: "Colour", value: r.preferred_color },
        r.required_date && { label: "Needed by", value: r.required_date },
        r.measurements && { label: "Measurements", value: r.measurements },
      ].filter((d): d is { label: string; value: string } => Boolean(d)),
      message: r.design_description,
      status: r.status,
      adminNote: r.admin_note,
      createdAt: r.created_at,
      imageUrl: r.reference_image_path ? signed.get(r.reference_image_path) ?? null : null,
      imageMissing: Boolean(r.reference_image_path) && !signed.has(r.reference_image_path!),
      // A ten-digit number is a local Indian mobile; WhatsApp needs the country code.
      whatsappUrl: digits ? `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}` : null,
    };
  });

  return (
    <>
      <PageHeader eyebrow="Enquiries" title="Custom stitching" />
      <Flash saved={one(params.saved) || undefined} error={one(params.error) || undefined} />
      <nav aria-label="Enquiry status" className="mb-6 flex flex-wrap gap-2">
        {["", ...STATUSES].map((s) => (
          <Link key={s || "all"} href={s ? `/admin/enquiries/custom-stitching?status=${s}` : "/admin/enquiries/custom-stitching"} aria-current={s === status ? "page" : undefined} className={s === status ? primaryBtn : ghostBtn}>
            {s ? statusLabel(s) : "All"}
          </Link>
        ))}
      </nav>
      {error ? (
        <LoadError />
      ) : (
        <>
          <EnquiryList kind="custom" items={items} statuses={[...STATUSES]} emptyText={status || page > 1 ? "No enquiries match." : "No custom stitching enquiries yet."} />
          <Pager path="/admin/enquiries/custom-stitching" query={{ status }} page={page} pages={pageCount(count ?? 0, PAGE_SIZE)} />
        </>
      )}
    </>
  );
}
