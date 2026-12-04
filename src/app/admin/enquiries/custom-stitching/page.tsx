import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { EnquiryList } from "@/components/admin/EnquiryList";
import { Flash, PageHeader } from "@/components/admin/ui";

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
}

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function CustomEnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("custom_stitching_enquiries")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<Row[]>();

  const items = (data ?? []).map((r) => ({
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
  }));

  return (
    <>
      <PageHeader eyebrow="Enquiries" title="Custom stitching" />
      <Flash saved={saved} error={error} />
      <EnquiryList
        kind="custom"
        items={items}
        statuses={["new", "contacted", "quoted", "in_progress", "completed", "closed"]}
        emptyText="No custom stitching enquiries yet."
      />
    </>
  );
}
