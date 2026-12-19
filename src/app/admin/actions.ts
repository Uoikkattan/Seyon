"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { CATALOG_TAG } from "@/lib/catalog-source";
import { isMissingSchema } from "@/lib/listing";
import { SETTINGS_TAG } from "@/lib/settings-source";
import { parseSettingsForm } from "@/lib/site-settings-schema";
import { buildProductDescription } from "@/lib/product-description";

/**
 * Every action re-verifies the admin role server-side (requireAdmin reads the
 * role from the database) before touching data, and RLS enforces it again.
 */

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STOCK = ["in_stock", "low_stock", "made_to_order", "by_consultation", "out_of_stock"];
const MOTIFS = ["blouse", "embroidery", "traditional", "custom", "studio", "customer"];
const ORDER_STATUSES = ["pending", "confirmed", "in_production", "ready", "shipped", "delivered", "cancelled"];
const CUSTOM_STATUSES = ["new", "contacted", "quoted", "in_progress", "completed", "closed"];
const CONTACT_STATUSES = ["new", "replied", "closed"];

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const bool = (fd: FormData, k: string) => fd.get(k) === "on";

function slugify(v: string) {
  return v
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function go(path: string, kind: "saved" | "error", message = "1"): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(message)}`);
}

function dbMessage(error: { code?: string; message: string }) {
  if (error.code === "23505") return "That slug or reference code is already in use.";
  if (error.code === "23503") return "This record is still referenced by other data.";
  if (isMissingSchema(error)) return "This needs database migrations 12 and 13 to be applied first.";
  if (error.code === "23514") return "A value failed validation (check lengths, price and stock).";
  if (error.code === "42501") return "You are not authorised to do that.";
  // Messages raised by our own order functions/guard are safe, intentional wording.
  if (/Invalid order status transition|can no longer be cancelled|Cancel this order with|Not authorised/.test(error.message)) {
    return error.message;
  }
  return "The database rejected this change.";
}

function refreshCatalog() {
  updateTag(CATALOG_TAG);
}

// ----------------------------------------------------------------- products
function parseColors(raw: string): { name: string; hex: string }[] | null {
  const out: { name: string; hex: string }[] = [];
  for (const line of raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(.+?)\s*[,|:]?\s*(#[0-9a-fA-F]{6})$/);
    if (!m) return null;
    out.push({ name: m[1].trim().slice(0, 40), hex: m[2].toUpperCase() });
  }
  return out;
}

export async function saveProductAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = str(formData, "id");
  const back = id ? `/admin/products/${id}` : "/admin/products/new";
  if (id && !UUID_RE.test(id)) go("/admin/products", "error", "Invalid product.");

  const name = str(formData, "name");
  const slug = str(formData, "slug") || slugify(name);
  const referenceCode = str(formData, "referenceCode");
  const categoryId = str(formData, "categoryId");
  const stockStatus = str(formData, "stockStatus");
  const priceRaw = str(formData, "price");
  const stockQtyRaw = str(formData, "stockQuantity");
  const colors = parseColors(str(formData, "colors"));

  if (!name) go(back, "error", "Product name is required.");
  if (!SLUG_RE.test(slug)) go(back, "error", "Slug may only contain lowercase letters, numbers and hyphens.");
  if (!referenceCode) go(back, "error", "Reference code is required.");
  if (!UUID_RE.test(categoryId)) go(back, "error", "Please choose a category.");
  if (!STOCK.includes(stockStatus)) go(back, "error", "Invalid stock status.");
  if (!colors) go(back, "error", "Colours must be one per line, like: Deep Wine #482B36");

  let price: number | null = null;
  if (priceRaw !== "") {
    price = Number(priceRaw);
    if (!Number.isFinite(price) || price < 0) go(back, "error", "Price must be a positive number or left blank.");
  }
  let stockQty: number | null = null;
  if (stockQtyRaw !== "") {
    stockQty = Number(stockQtyRaw);
    if (!Number.isInteger(stockQty) || stockQty < 0) go(back, "error", "Stock quantity must be a whole number of 0 or more.");
  }

  const compareRaw = str(formData, "compareAtPrice");
  let compareAt: number | null = null;
  if (compareRaw !== "") {
    compareAt = Number(compareRaw);
    if (!Number.isFinite(compareAt) || price === null || compareAt <= price) {
      go(back, "error", "The original price must be higher than the selling price.");
    }
  }
  // Only sent when used, so saving still works before migration 12 is applied.
  const discount = compareRaw !== "" || str(formData, "hadCompareAt") === "1" ? { compare_at_price_inr: compareAt } : {};

  const supabase = await createClient();
  let description = str(formData, "description");
  if (!description) {
    const [{ data: category }, { data: images }] = await Promise.all([
      supabase.from("categories").select("name").eq("id", categoryId).maybeSingle<{ name: string }>(),
      id
        ? supabase.from("product_images").select("alt_text").eq("product_id", id).order("sort_order")
        : Promise.resolve({ data: [] as { alt_text: string }[], error: null }),
    ]);
    description = buildProductDescription({
      name,
      category: category?.name ?? "",
      shortDescription: str(formData, "shortDescription"),
      colors: colors.map((color) => color.name),
      sizes: str(formData, "sizes").split(",").map((size) => size.trim()).filter(Boolean),
      customizationInfo: str(formData, "customizationInfo"),
      photoEvidence: (images ?? []).map((image) => image.alt_text).filter(Boolean),
    });
  }

  const row = {
    ...discount,
    name,
    slug,
    reference_code: referenceCode,
    category_id: categoryId,
    short_description: str(formData, "shortDescription"),
    description,
    price_inr: price,
    price_note: str(formData, "priceNote") || "Price confirmed upon consultation",
    stock_status: stockStatus,
    stock_quantity: stockQty,
    auto_oos_restore_status: null,
    sizes: str(formData, "sizes").split(",").map((s) => s.trim()).filter(Boolean),
    colors,
    customization_info: str(formData, "customizationInfo"),
    is_featured: bool(formData, "isFeatured"),
    is_latest: bool(formData, "isLatest"),
    is_published: bool(formData, "isPublished"),
  };

  if (id) {
    const { error } = await supabase.from("products").update(row).eq("id", id);
    if (error) go(back, "error", dbMessage(error));
    refreshCatalog();
    go(back, "saved");
  }
  const { data, error } = await supabase
    .from("products")
    .insert({ ...row, created_by: admin.id })
    .select("id")
    .single();
  if (error || !data) go(back, "error", error ? dbMessage(error) : "Could not create product.");
  refreshCatalog();
  go(`/admin/products/${data.id}`, "saved", "created");
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/admin/products", "error", "Invalid product.");
  const supabase = await createClient();

  // Delete the row first (image rows cascade); remove the stored files only once that
  // succeeded, so a refused delete never leaves a product without its photos.
  const { data: images } = await supabase
    .from("product_images")
    .select("storage_path")
    .eq("product_id", id);
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) go(`/admin/products/${id}`, "error", dbMessage(error));
  if (images?.length) {
    await supabase.storage.from("product-images").remove(images.map((i) => i.storage_path));
  }
  refreshCatalog();
  go("/admin/products", "saved", "deleted");
}

// ------------------------------------------------------------------- images
const IMAGE_PATH_RE = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|avif)$/i;

/** Called after the browser uploads a file to Storage (admin session, RLS-checked). */
export async function registerProductImageAction(
  productId: string,
  storagePath: string,
  altText: string
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const m = IMAGE_PATH_RE.exec(storagePath);
  if (!UUID_RE.test(productId) || !m || m[1].toLowerCase() !== productId.toLowerCase()) {
    return { ok: false, error: "Invalid image path." };
  }
  const supabase = await createClient();
  const { count } = await supabase
    .from("product_images")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId);
  const { error } = await supabase.from("product_images").insert({
    product_id: productId,
    storage_path: storagePath,
    alt_text: altText.slice(0, 200),
    sort_order: count ?? 0,
  });
  if (error) {
    await supabase.storage.from("product-images").remove([storagePath]);
    return { ok: false, error: dbMessage(error) };
  }
  refreshCatalog();
  return { ok: true };
}

export async function deleteProductImageAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const productId = str(formData, "productId");
  if (!UUID_RE.test(id) || !UUID_RE.test(productId)) go("/admin/products", "error", "Invalid image.");
  const supabase = await createClient();
  const { data } = await supabase.from("product_images").select("storage_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("product_images").delete().eq("id", id);
  if (error) go(`/admin/products/${productId}`, "error", dbMessage(error));
  if (data) await supabase.storage.from("product-images").remove([data.storage_path]);
  refreshCatalog();
  go(`/admin/products/${productId}`, "saved", "image removed");
}

export async function makePrimaryImageAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const productId = str(formData, "productId");
  if (!UUID_RE.test(id) || !UUID_RE.test(productId)) go("/admin/products", "error", "Invalid image.");
  const supabase = await createClient();
  const { data: imgs } = await supabase
    .from("product_images")
    .select("id")
    .eq("product_id", productId)
    .order("sort_order");
  const order = [id, ...(imgs ?? []).map((i) => i.id).filter((x) => x !== id)];
  for (let i = 0; i < order.length; i++) {
    await supabase.from("product_images").update({ sort_order: i }).eq("id", order[i]);
  }
  refreshCatalog();
  go(`/admin/products/${productId}`, "saved", "primary image set");
}

/** Moves one image a step earlier or later; the database applies the whole order at once. */
export async function moveImageAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const productId = str(formData, "productId");
  const step = str(formData, "direction") === "up" ? -1 : 1;
  if (!UUID_RE.test(id) || !UUID_RE.test(productId)) go("/admin/products", "error", "Invalid image.");
  const back = `/admin/products/${productId}`;
  const supabase = await createClient();
  const { data, error } = await supabase.from("product_images").select("id").eq("product_id", productId).order("sort_order").order("created_at");
  if (error || !data) go(back, "error", "The images could not be read.");
  const ids = data.map((i) => i.id as string);
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) go(back, "error", "That image cannot be moved further.");
  [ids[from], ids[to]] = [ids[to], ids[from]];
  const { error: rpcError } = await supabase.rpc("admin_reorder_product_images", { p_product_id: productId, p_image_ids: ids });
  if (rpcError) go(back, "error", dbMessage(rpcError));
  refreshCatalog();
  go(back, "saved", "image order updated");
}

export async function setPublishedAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/admin/products", "error", "Invalid product.");
  const publish = str(formData, "publish") === "1";
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").update({ is_published: publish }).eq("id", id).select("id");
  if (error) go("/admin/products", "error", dbMessage(error));
  if (!data?.length) go("/admin/products", "error", "Product not found.");
  refreshCatalog();
  go("/admin/products", "saved", publish ? "published" : "unpublished");
}

// --------------------------------------------------------------- categories
export async function saveCategoryAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const name = str(formData, "name");
  const slug = str(formData, "slug") || slugify(name);
  const motif = str(formData, "motif");
  const sortRaw = Number(str(formData, "sortOrder") || "0");
  const back = "/admin/categories";

  if (!name) go(back, "error", "Category name is required.");
  if (!SLUG_RE.test(slug)) go(back, "error", "Slug may only contain lowercase letters, numbers and hyphens.");
  if (!MOTIFS.includes(motif)) go(back, "error", "Invalid motif.");
  if (!Number.isInteger(sortRaw)) go(back, "error", "Sort order must be a whole number.");

  const row = {
    name,
    slug,
    tagline: str(formData, "tagline"),
    description: str(formData, "description"),
    motif,
    sort_order: sortRaw,
    is_featured: bool(formData, "isFeatured"),
    is_active: bool(formData, "isActive"),
  };
  const supabase = await createClient();
  const { error } = id && UUID_RE.test(id)
    ? await supabase.from("categories").update(row).eq("id", id)
    : await supabase.from("categories").insert(row);
  if (error) go(back, "error", dbMessage(error));
  refreshCatalog();
  go(back, "saved");
}

export async function deleteCategoryAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/admin/categories", "error", "Invalid category.");
  const supabase = await createClient();
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    go(
      "/admin/categories",
      "error",
      error.code === "23503"
        ? "This category still has products. Move or delete them first."
        : dbMessage(error)
    );
  }
  refreshCatalog();
  go("/admin/categories", "saved", "deleted");
}

// ---------------------------------------------------- orders and enquiries
export async function updateOrderStatusAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!UUID_RE.test(id) || !ORDER_STATUSES.includes(status)) go("/admin/orders", "error", "Invalid order update.");
  const back = str(formData, "back") === "detail" ? `/admin/orders/${id}` : "/admin/orders";
  const supabase = await createClient();
  if (status === "cancelled") {
    // Every cancellation goes through the database function so reserved stock is restored
    // exactly once and any captured payment is flagged for refund. The status guard
    // (migration 09) rejects a plain UPDATE to "cancelled" while stock is still reserved.
    const { error: rpcErr } = await supabase.rpc("admin_cancel_order", {
      p_order_id: id,
      p_reason: "cancelled",
    });
    if (rpcErr) go(back, "error", dbMessage(rpcErr));
    go(back, "saved");
  }

  const { data, error } = await supabase.from("orders").update({ status }).eq("id", id).select("id");
  if (error) go(back, "error", dbMessage(error));
  if (!data?.length) go(back, "error", "Order not found.");
  go(back, "saved");
}

export async function updateEnquiryAction(formData: FormData) {
  await requireAdmin();
  const kind = str(formData, "kind");
  const id = str(formData, "id");
  const status = str(formData, "status");
  const note = str(formData, "adminNote");
  const back = kind === "custom" ? "/admin/enquiries/custom-stitching" : "/admin/enquiries/contact";
  const allowed = kind === "custom" ? CUSTOM_STATUSES : CONTACT_STATUSES;
  if (!UUID_RE.test(id) || !allowed.includes(status) || note.length > 2000) go(back, "error", "Invalid update.");
  const supabase = await createClient();
  const { error } = await supabase
    .from(kind === "custom" ? "custom_stitching_enquiries" : "contact_enquiries")
    .update({ status, admin_note: note || null })
    .eq("id", id);
  if (error) go(back, "error", dbMessage(error));
  go(back, "saved");
}

/**
 * Records a refund that an admin performed MANUALLY in the Razorpay dashboard.
 * The database function is admin-only, forward-only (required → initiated → completed),
 * needs a reference, and never contacts Razorpay.
 */
export async function setRefundStatusAction(formData: FormData) {
  await requireAdmin();
  const paymentId = str(formData, "paymentId");
  const status = str(formData, "refundStatus");
  const reference = str(formData, "refundReference");
  if (!UUID_RE.test(paymentId) || !["initiated", "completed"].includes(status) || !reference || reference.length > 100) {
    go("/admin/orders", "error", "Enter the refund reference (e.g. the Razorpay refund id) and a valid status.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_refund_status", {
    p_payment_id: paymentId,
    p_status: status,
    p_reference: reference,
  });
  if (error) {
    go(
      "/admin/orders",
      "error",
      /already|not flagged|not authorised/i.test(error.message)
        ? error.message
        : "Could not record the refund status."
    );
  }
  go("/admin/orders", "saved", `refund ${status}`);
}

// ------------------------------------------------------ reviews and settings
export async function moderateReviewAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const decision = str(formData, "decision");
  const state = ["pending", "approved", "rejected"].includes(str(formData, "state")) ? str(formData, "state") : "pending";
  const back = `/admin/reviews?state=${state}`;
  if (!UUID_RE.test(id) || !["approved", "rejected"].includes(decision)) go(back, "error", "Invalid review update.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("reviews").update({ moderation_status: decision }).eq("id", id).select("id");
  if (error) go(back, "error", dbMessage(error));
  if (!data?.length) go(back, "error", "Review not found.");
  refreshCatalog();
  go(back, "saved", `review ${decision}`);
}

export async function saveSettingsAction(formData: FormData) {
  await requireAdmin();
  const parsed = parseSettingsForm(formData);
  if (!parsed.ok) go("/admin/settings", "error", parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("site_settings").upsert(parsed.rows, { onConflict: "key" });
  if (error) go("/admin/settings", "error", dbMessage(error));
  updateTag(SETTINGS_TAG);
  go("/admin/settings", "saved");
}

/** Admin-only internal note on an order (public.order_admin_notes, never visible to customers). */
export async function saveOrderNoteAction(formData: FormData) {
  await requireAdmin();
  const orderId = str(formData, "orderId");
  const note = str(formData, "note");
  if (!UUID_RE.test(orderId)) go("/admin/orders", "error", "Invalid order.");
  const back = `/admin/orders/${orderId}`;
  if (note.length > 2000) go(back, "error", "The note must be 2000 characters or fewer.");
  const supabase = await createClient();
  const { error } = note
    ? await supabase.from("order_admin_notes").upsert({ order_id: orderId, note }, { onConflict: "order_id" })
    : await supabase.from("order_admin_notes").delete().eq("order_id", orderId);
  if (error) go(back, "error", dbMessage(error));
  go(back, "saved");
}
