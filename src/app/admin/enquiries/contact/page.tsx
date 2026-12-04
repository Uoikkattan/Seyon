import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { EnquiryList } from "@/components/admin/EnquiryList";
import { Flash, PageHeader } from "@/components/admin/ui";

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

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function ContactEnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("contact_enquiries")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<Row[]>();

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
      <EnquiryList kind="contact" items={items} statuses={["new", "replied", "closed"]} emptyText="No contact messages yet." />
    </>
  );
}
