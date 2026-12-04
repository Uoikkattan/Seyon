/** Unit tests for settings, listings, catalogue queries, reviews, uploads, e-mail and jobs. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { productDiscount, sampleProducts, type CatalogProduct } from "@/data/catalog";
import { availabilityOf, filterProducts, paginate, sortKey, sortProducts } from "@/lib/catalog-query";
import { saveEnquiryWithImage, type EnquiryStore } from "@/lib/custom-enquiry";
import { accountStatus } from "@/lib/customers";
import { dispatchEmails, type OutboxRow } from "@/lib/email/dispatch";
import { createResendSender, type OutgoingEmail } from "@/lib/email/provider";
import { renderEmail } from "@/lib/email/templates";
import { checkCronRequest, expiryMinutes } from "@/lib/jobs/cron-auth";
import { choice, isMissingSchema, pageNumber, searchTerm, withQuery, ORDER_STATUSES } from "@/lib/listing";
import { readReferenceImage, REFERENCE_MAX_BYTES, REFERENCE_PATH_RE, sniffImage } from "@/lib/reference-image";
import { averageRating, parseReview } from "@/lib/review-validation";
import { cleanValue, DEFAULT_SETTINGS, mergeSettings, parseSettingsForm } from "@/lib/site-settings-schema";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};
const product = (over: Partial<CatalogProduct>): CatalogProduct => ({ ...sampleProducts[0], ...over });
const UUID = "11111111-2222-3333-4444-555555555555";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const context = { storeName: "SEYON", siteUrl: "https://shop.example", contactEmail: "" };

test("settings: unsafe links, scripts and oversized values are rejected", () => {
  assert.equal(cleanValue("instagramUrl", "javascript:alert(1)"), null);
  assert.equal(cleanValue("instagramUrl", "http://insecure.example"), null);
  assert.equal(cleanValue("promoLinkHref", "//evil.example"), null);
  assert.equal(cleanValue("promoLinkHref", "/\\evil.example"), null);
  assert.equal(cleanValue("promoLinkHref", "/collections?sort=newest"), "/collections?sort=newest");
  assert.equal(cleanValue("logoPath", "../secret.png"), null);
  assert.equal(cleanValue("logoPath", `branding/${UUID}.svg`), null);
  assert.equal(cleanValue("storeName", "x".repeat(81)), null);
  assert.equal(cleanValue("contactEmail", "not-an-address"), null);
});

test("settings: invalid database values fall back to defaults and unknown keys are ignored", () => {
  const merged = mergeSettings([
    { key: "store", value: { storeName: "", instagramUrl: "javascript:x", contactPhone: "0000000000", secret: "x" } },
    { key: "storefront", value: { showSampleCatalogue: false, promoEnabled: "yes" } },
  ]);
  assert.equal(merged.storeName, DEFAULT_SETTINGS.storeName);
  assert.equal(merged.instagramUrl, DEFAULT_SETTINGS.instagramUrl);
  assert.equal(merged.contactPhone, "0000000000");
  assert.equal(merged.showSampleCatalogue, false);
  assert.equal(merged.promoEnabled, false);
  assert.equal("secret" in merged, false);
});

test("settings form: requires a store name and writes only the two public rows", () => {
  assert.equal(parseSettingsForm(form({ tagline: "t" })).ok, false);
  const ok = parseSettingsForm(form({ storeName: "SEYON", tagline: "t", announcementEnabled: "on" }));
  assert.ok(ok.ok);
  assert.deepEqual(ok.rows.map((r) => r.key), ["store", "storefront"]);
  assert.equal(ok.rows[1].value.announcementEnabled, true);
  assert.equal(ok.rows[1].value.promoEnabled, false);
});

test("listing helpers sanitise query parameters", () => {
  assert.equal(pageNumber("-3"), 1);
  assert.equal(pageNumber("2.5"), 1);
  assert.equal(pageNumber(["4", "9"]), 4);
  assert.equal(choice("hacked", ORDER_STATUSES), "");
  assert.equal(searchTerm(`a\u0000${"b".repeat(200)}`).length, 80);
  assert.equal(withQuery("/x", { q: "a b", page: 1, s: "" }), "/x?q=a+b");
  assert.equal(isMissingSchema({ code: "PGRST202" }), true);
  assert.equal(isMissingSchema({ code: "42501" }), false);
});

test("catalogue: search, availability, price sorting and paging", () => {
  const list = [
    product({ id: "a", name: "Wine Blouse", priceInr: 900, stockStatus: "Low Stock (2 left)" }),
    product({ id: "b", name: "Ivory Gown", priceInr: null, stockStatus: "In Stock" }),
    product({ id: "c", name: "Wine Gown", priceInr: 500, stockStatus: "Low Stock" }),
  ];
  assert.deepEqual(filterProducts(list, { query: "gown wine" }).map((p) => p.id), ["c"]);
  assert.deepEqual(filterProducts(list, { availability: "Low Stock" }).map((p) => p.id), ["a", "c"]);
  assert.equal(availabilityOf("Low Stock (12 left)"), "Low Stock");
  assert.deepEqual(sortProducts(list, "price-asc").map((p) => p.id), ["c", "a", "b"]);
  assert.deepEqual(sortProducts(list, "price-desc").map((p) => p.id), ["a", "c", "b"]);
  assert.deepEqual(sortProducts(list, "newest").map((p) => p.id), ["a", "b", "c"]);
  assert.equal(sortKey("drop table"), "newest");
  assert.deepEqual(paginate([1, 2, 3, 4, 5], 99, 2), { page: 3, pages: 3, items: [5] });
  assert.equal(paginate([], Number.NaN).page, 1);
});

test("discounts are only advertised when both prices are real", () => {
  assert.equal(productDiscount({ priceInr: null, compareAtPriceInr: 100 }), null);
  assert.equal(productDiscount({ priceInr: 100, compareAtPriceInr: 100 }), null);
  assert.equal(productDiscount({ priceInr: 100 }), null);
  assert.equal(productDiscount({ priceInr: 750, compareAtPriceInr: 1000 })?.percent, 25);
});

test("reviews: rating and text limits", () => {
  const base = { productId: UUID, rating: "5", body: "Beautiful stitching." };
  assert.ok(parseReview(form(base)).ok);
  const invalid: Record<string, string>[] = [{ rating: "0" }, { rating: "4.5" }, { rating: "" }, { body: "short" }, { productId: "x" }, { title: "t".repeat(121) }];
  for (const bad of invalid) {
    assert.equal(parseReview(form({ ...base, ...bad })).ok, false, JSON.stringify(bad));
  }
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([5, 4, 4]), 4.3);
});

test("customer account status", () => {
  const now = Date.parse("2026-01-01T00:00:00Z");
  assert.equal(accountStatus({ banned_until: "2027-01-01T00:00:00Z", email_confirmed_at: "x" }, now), "Suspended");
  assert.equal(accountStatus({ banned_until: "2025-01-01T00:00:00Z", email_confirmed_at: "x" }, now), "Active");
  assert.equal(accountStatus({ banned_until: null, email_confirmed_at: null }, now), "E-mail not confirmed");
});

test("reference images are identified by content, not by name", async () => {
  assert.equal(sniffImage(PNG)?.ext, "png");
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext, "jpg");
  assert.equal(sniffImage(new TextEncoder().encode("RIFF0000WEBPxx"))?.ext, "webp");
  assert.equal(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  const disguised = await readReferenceImage(new Blob(["<html>"], { type: "image/png" }));
  assert.equal(disguised.ok, false);
  const huge = await readReferenceImage(new Blob([new Uint8Array(REFERENCE_MAX_BYTES + 1)]));
  assert.equal(huge.ok, false);
});

function fakeStore(fail: "upload" | "insert" | null) {
  const log: string[] = [];
  let row: Record<string, unknown> = {};
  const store: EnquiryStore = {
    upload: async (bucket, p) => (log.push(`upload ${bucket} ${p}`), { error: fail === "upload" ? new Error("x") : null }),
    remove: async (_bucket, p) => (log.push(`remove ${p}`), { error: null }),
    insert: async (r) => ((row = r), { error: fail === "insert" ? { message: "Too many enquiries" } : null }),
  };
  return { store, log, row: () => row };
}

test("enquiry with image: stored privately, and cleaned up if saving fails", async () => {
  const image = { bytes: PNG, kind: sniffImage(PNG)! };
  const good = fakeStore(null);
  assert.deepEqual(await saveEnquiryWithImage(good.store, { full_name: "T" }, image, () => UUID), { saved: true });
  assert.equal(good.log[0], `upload custom-references ${UUID}.png`);
  assert.match(String(good.row().reference_image_path), REFERENCE_PATH_RE);

  const noUpload = fakeStore("upload");
  assert.deepEqual(await saveEnquiryWithImage(noUpload.store, {}, image, () => UUID), { saved: false, reason: "upload" });
  assert.deepEqual(noUpload.row(), {});

  const noInsert = fakeStore("insert");
  const result = await saveEnquiryWithImage(noInsert.store, {}, image, () => UUID);
  assert.equal(result.saved, false);
  assert.equal(noInsert.log.at(-1), `remove ${UUID}.png`);
});

test("e-mail templates are truthful, escaped and echo nothing from the contact form", () => {
  const received = renderEmail("order_received", { order_number: "SEY-1", order_id: UUID }, context)!;
  assert.match(received.text, /not a payment receipt/);
  assert.match(received.text, new RegExp(`https://shop.example/account/orders/${UUID}`));
  const nasty = renderEmail("order_status", { order_number: "<script>x</script>", status: "shipped" }, { ...context, siteUrl: "" })!;
  assert.doesNotMatch(nasty.html, /<script>/);
  assert.doesNotMatch(nasty.text, /View your order/);
  const contact = renderEmail("contact_received", { message: "BUY NOW" }, context)!;
  assert.doesNotMatch(contact.text + contact.html, /BUY NOW/);
  assert.equal(renderEmail("order_status", { order_number: "SEY-1", status: "pending" }, context), null);
  assert.equal(renderEmail("payment_confirmed", { order_number: "SEY-1" }, context), null);
  assert.equal(renderEmail("unknown", { order_number: "SEY-1" }, context), null);
});

test("refund and custom-stitching e-mails say only what happened", () => {
  const started = renderEmail("refund_update", { order_number: "SEY-1", order_id: UUID, refund_status: "initiated" }, context)!;
  assert.match(started.text, /has been started/);
  assert.doesNotMatch(started.text, /completed/);
  assert.match(renderEmail("refund_update", { order_number: "SEY-1", refund_status: "completed" }, context)!.text, /recorded as completed/);
  assert.equal(renderEmail("refund_update", { order_number: "SEY-1", refund_status: "required" }, context), null);
  const customer = renderEmail("custom_received", { full_name: "BUY NOW" }, context)!;
  assert.doesNotMatch(customer.text + customer.html, /BUY NOW/);
  const studio = renderEmail("studio_new_custom", {}, context)!;
  assert.match(studio.text, new RegExp("https://shop.example/admin/enquiries/custom-stitching"));
});

test("e-mail provider reports failures without leaking the key", async () => {
  const seen: RequestInit[] = [];
  const reply = (status: number) =>
    createResendSender({ apiKey: "test-key-value", from: "shop@shop.example", fetchImpl: async (_u, init) => (seen.push(init!), new Response("{}", { status })) });
  const message: OutgoingEmail = { to: "a@b.example", subject: "s", text: "t", html: "h", idempotencyKey: "k-1" };
  assert.deepEqual(await reply(200)(message), { ok: true });
  assert.equal((seen[0].headers as Record<string, string>)["Idempotency-Key"], "k-1");
  assert.deepEqual(await reply(422)(message), { ok: false, error: "provider responded 422" });
  const offline = createResendSender({ apiKey: "test-key-value", from: "x", fetchImpl: async () => { throw new Error("test-key-value"); } });
  assert.deepEqual(await offline(message), { ok: false, error: "provider unreachable" });
});

test("e-mail dispatch records each outcome and never reports false success", async () => {
  const rows: OutboxRow[] = [
    { id: 1, template: "order_received", to_email: "a@b.example", payload: { order_number: "SEY-1" }, attempts: 1 },
    { id: 2, template: "order_received", to_email: null, payload: { order_number: "SEY-2" }, attempts: 1 },
    { id: 3, template: "order_received", to_email: "c@b.example", payload: {}, attempts: 1 },
    { id: 4, template: "order_received", to_email: "d@b.example", payload: { order_number: "SEY-4" }, attempts: 1 },
  ];
  const finished: [number, boolean, string | null][] = [];
  const sentTo: string[] = [];
  const summary = await dispatchEmails({
    claim: async () => rows,
    finish: async (id, ok, error) => {
      if (id === 4) throw new Error("db down");
      finished.push([id, ok, error]);
    },
    send: async (m) => (sentTo.push(m.to), { ok: true }),
    context,
  });
  assert.deepEqual(summary, { claimed: 4, sent: 2, failed: 2, unrecorded: 1 });
  assert.deepEqual(sentTo, ["a@b.example", "d@b.example"]);
  assert.deepEqual(finished.map(([id, ok]) => [id, ok]), [[1, true], [2, false], [3, false]]);
});

test("job endpoints need a long secret sent as a bearer token", () => {
  const secret = "s".repeat(32);
  assert.equal(checkCronRequest(`Bearer ${secret}`, secret), "ok");
  assert.equal(checkCronRequest(`Bearer ${secret}x`, secret), "unauthorised");
  assert.equal(checkCronRequest(secret, secret), "unauthorised");
  assert.equal(checkCronRequest(null, secret), "unauthorised");
  assert.equal(checkCronRequest("Bearer ", ""), "not_configured");
  assert.equal(checkCronRequest("Bearer short", "short"), "not_configured");
  assert.equal(expiryMinutes(undefined), 60);
  assert.equal(expiryMinutes("5"), 60);
  assert.equal(expiryMinutes("90"), 90);
  for (const route of ["dispatch-emails", "expire-orders"]) {
    const source = read(`src/app/api/cron/${route}/route.ts`);
    assert.ok(source.indexOf("checkCronRequest(") < source.indexOf("createServiceClient()", source.indexOf("async function run")), route);
  }
});

test("every admin page and admin action checks the role on the server", () => {
  const pages = fs.readdirSync(path.join(process.cwd(), "src/app/admin"), { recursive: true }).map(String).filter((f) => f.endsWith("page.tsx"));
  assert.ok(pages.length >= 13, `found ${pages.length}`);
  for (const file of pages) assert.match(read(`src/app/admin/${file}`), /await requireAdmin\(\)/, file);
  const actions = read("src/app/admin/actions.ts").split(/export async function /).slice(1);
  for (const action of actions) assert.match(action, /await requireAdmin\(\)/, action.slice(0, 40));
});
