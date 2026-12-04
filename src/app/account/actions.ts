"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_RE = /^[0-9+() -]{6,20}$/;
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function go(kind: "saved" | "error", message = "1"): never {
  redirect(`/account?${kind}=${encodeURIComponent(message)}`);
}

/** All writes use the user's own session: RLS limits them to their own rows. */
export async function updateProfileAction(formData: FormData) {
  const user = await requireUser();
  const fullName = s(formData, "fullName");
  const phone = s(formData, "phone");
  if (fullName.length < 2 || fullName.length > 120) go("error", "Please enter your name.");
  if (phone && !PHONE_RE.test(phone)) go("error", "Please enter a valid phone number.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone: phone || null })
    .eq("id", user.id);
  if (error) go("error", "Could not update your profile.");
  go("saved", "profile");
}

export async function saveAddressAction(formData: FormData) {
  const user = await requireUser();
  const id = s(formData, "id");
  if (id && !UUID_RE.test(id)) go("error", "Invalid address.");

  const row = {
    label: s(formData, "label") || "Home",
    recipient_name: s(formData, "recipientName"),
    phone: s(formData, "phone"),
    line1: s(formData, "line1"),
    line2: s(formData, "line2") || null,
    city: s(formData, "city"),
    state: s(formData, "state"),
    postal_code: s(formData, "postalCode"),
    country: s(formData, "country") || "India",
  };
  if (!row.recipient_name || !row.line1 || !row.city || !row.state)
    go("error", "Please complete the required address fields.");
  if (
    row.label.length > 40 ||
    row.recipient_name.length > 120 ||
    row.line1.length > 200 ||
    (row.line2 && row.line2.length > 200) ||
    row.city.length > 80 ||
    row.state.length > 80 ||
    row.country.length > 60
  ) {
    go("error", "One or more address fields exceed the maximum length.");
  }
  if (!PHONE_RE.test(row.phone)) go("error", "Please enter a valid phone number.");
  if (!/^[A-Za-z0-9 -]{3,12}$/.test(row.postal_code)) go("error", "Please enter a valid postal code.");

  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase
      .from("customer_addresses")
      .update(row)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id");
    if (error || !data || data.length === 0) go("error", "Could not update the address.");
    go("saved", "address updated");
  }

  const { count } = await supabase
    .from("customer_addresses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  const { error } = await supabase
    .from("customer_addresses")
    .insert({ ...row, user_id: user.id, is_default: (count ?? 0) === 0 });
  if (error) go("error", "Could not save the address.");
  go("saved", "address added");
}

export async function deleteAddressAction(formData: FormData) {
  const user = await requireUser();
  const id = s(formData, "id");
  if (!UUID_RE.test(id)) go("error", "Invalid address.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_addresses")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error || !data || data.length === 0) go("error", "Could not delete the address.");
  go("saved", "address removed");
}

export async function setDefaultAddressAction(formData: FormData) {
  const user = await requireUser();
  const id = s(formData, "id");
  if (!UUID_RE.test(id)) go("error", "Invalid address.");
  const supabase = await createClient();
  // Confirm the address is the caller's BEFORE clearing, or a stale id would remove
  // the existing default and still report success.
  const { data: owned } = await supabase
    .from("customer_addresses")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!owned) go("error", "Address not found.");

  // Clear first: a partial unique index allows only one default per user.
  await supabase.from("customer_addresses").update({ is_default: false }).eq("user_id", user.id);
  const { error } = await supabase
    .from("customer_addresses")
    .update({ is_default: true })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) go("error", "Could not change the default address.");
  go("saved", "default address updated");
}

export async function cancelOrderAction(formData: FormData) {
  const user = await requireUser("/account");
  const id = s(formData, "id");
  if (!UUID_RE.test(id)) go("error", "Invalid order.");

  const supabase = await createClient();
  const { data: order, error: fetchErr } = await supabase
    .from("orders")
    .select("id, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchErr || !order) go("error", "Order not found.");
  if (order.status !== "pending") {
    go("error", "Only pending orders can be cancelled.");
  }

  const { error } = await supabase.rpc("cancel_order_and_restore_stock", {
    p_order_id: id,
    p_reason: "cancelled",
  });
  if (error) {
    go(
      "error",
      error.message.includes("Could not find the function")
        ? "Order cancellation is unavailable until the D3 migration is applied in Supabase."
        : "Could not cancel the order."
    );
  }
  go("saved", "order cancelled");
}
