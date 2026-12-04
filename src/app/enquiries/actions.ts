"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { TOO_MANY_REQUESTS, withinLimit } from "@/lib/request-limits";

export type EnquiryResult = { saved: true } | { saved: false; message: string };

const NOT_CONFIGURED: EnquiryResult = {
  saved: false,
  message:
    "Online enquiries are not switched on yet. Please contact us on WhatsApp or Instagram instead.",
};
const FAILED: EnquiryResult = {
  saved: false,
  message: "We could not save your enquiry. Please check your details and try again.",
};

const LIMITED: EnquiryResult = { saved: false, message: TOO_MANY_REQUESTS };
const failure = (error: { message: string }) => (/too many enquiries/i.test(error.message) ? LIMITED : FAILED);

const s = (v: FormDataEntryValue | null) => String(v ?? "").trim();

/**
 * Public submission. Runs as the anonymous role (or the signed-in user); RLS
 * allows INSERT only, with status forced to 'new' and no read-back.
 */
export async function submitCustomStitchingEnquiry(formData: FormData): Promise<EnquiryResult> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const whatsapp = s(formData.get("whatsappNumber")).replace(/\D/g, "");
  const row = {
    full_name: s(formData.get("fullName")).slice(0, 120),
    whatsapp_number: whatsapp,
    clothing_category: s(formData.get("clothingCategory")).slice(0, 80),
    design_description: s(formData.get("designDescription")).slice(0, 3000),
    preferred_size: s(formData.get("preferredSize")).slice(0, 40) || null,
    measurements: s(formData.get("measurements")).slice(0, 2000) || null,
    preferred_color: s(formData.get("preferredColor")).slice(0, 80) || null,
    required_date: /^\d{4}-\d{2}-\d{2}$/.test(s(formData.get("deliveryDate")))
      ? s(formData.get("deliveryDate"))
      : null,
  };
  if (!row.full_name || !/^\d{10,15}$/.test(whatsapp) || row.design_description.length < 15) {
    return FAILED;
  }
  if (!(await withinLimit("enquiry"))) return LIMITED;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("custom_stitching_enquiries")
    .insert({ ...row, user_id: user?.id ?? null });
  return error ? failure(error) : { saved: true };
}

export async function submitContactEnquiry(formData: FormData): Promise<EnquiryResult> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const row = {
    name: s(formData.get("name")).slice(0, 120),
    contact: s(formData.get("contact")).slice(0, 160),
    subject: s(formData.get("subject")).slice(0, 160) || null,
    message: s(formData.get("message")).slice(0, 3000),
  };
  if (!row.name || row.contact.length < 3 || row.message.length < 10) return FAILED;
  if (!(await withinLimit("enquiry"))) return LIMITED;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("contact_enquiries")
    .insert({ ...row, user_id: user?.id ?? null });
  return error ? failure(error) : { saved: true };
}
