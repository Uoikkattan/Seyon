/**
 * Transactional e-mail texts. Registration and password-reset messages are sent by
 * Supabase Auth and are configured there, not here.
 */
export interface EmailContext {
  storeName: string;
  /** Canonical site address, or "" when none is configured (links are then left out). */
  siteUrl: string;
  contactEmail: string;
}

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

const STATUS_LINES: Record<string, string> = {
  in_production: "is now being made",
  ready: "is ready",
  shipped: "has been shipped",
  delivered: "has been marked as delivered",
  cancelled: "has been cancelled",
};

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

/** Returns null when the queued row cannot be turned into a truthful message. */
export function renderEmail(
  template: string,
  payload: Record<string, unknown>,
  context: EmailContext
): EmailContent | null {
  const number = text(payload.order_number, 60);
  const orderId = text(payload.order_id, 40);
  const link = context.siteUrl && /^[0-9a-f-]{36}$/i.test(orderId) ? `${context.siteUrl.replace(/\/$/, "")}/account/orders/${orderId}` : "";
  let subject: string;
  let lines: string[];

  if (template === "contact_received") {
    // Deliberately fixed: nothing typed into the public form is echoed back.
    subject = "We received your message";
    lines = ["Thank you for contacting us. We have received your message and will reply soon.", "If you did not send a message, you can ignore this e-mail."];
  } else if (template === "custom_received") {
    subject = "We received your custom stitching request";
    lines = ["Thank you. We have received your custom stitching request and will contact you on WhatsApp."];
  } else if (template === "studio_new_custom") {
    const admin = context.siteUrl ? `${context.siteUrl.replace(/\/$/, "")}/admin/enquiries/custom-stitching` : "the admin area";
    subject = "New custom stitching enquiry";
    lines = [`A new custom stitching enquiry is waiting. Open ${admin} to read it.`];
  } else if (!number) {
    return null;
  } else if (template === "order_received") {
    subject = `We received your order ${number}`;
    lines = [`Thank you. Your order ${number} has been received.`, "This message is not a payment receipt. A separate confirmation follows once payment succeeds."];
  } else if (template === "payment_confirmed") {
    const amount = Number(payload.amount_inr);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    subject = `Payment received for order ${number}`;
    lines = [`We have received your payment of ₹${amount.toLocaleString("en-IN")} for order ${number}.`];
  } else if (template === "refund_update") {
    const state = payload.refund_status;
    if (state !== "initiated" && state !== "completed") return null;
    subject = `Refund update for order ${number}`;
    lines = [
      state === "initiated"
        ? `A refund for your payment on order ${number} has been started.`
        : `The refund for your payment on order ${number} has been recorded as completed. Your bank may take a few days to show it.`,
    ];
  } else if (template === "order_status") {
    const line = STATUS_LINES[text(payload.status, 30)];
    if (!line) return null;
    subject = `Order ${number} update`;
    lines = [`Your order ${number} ${line}.`];
  } else {
    return null;
  }

  const signature = [context.storeName, context.contactEmail].filter(Boolean);
  const body = [...lines, ...(link ? [`View your order: ${link}`] : [])];
  return {
    subject: `${subject} — ${context.storeName}`.replace(/[\r\n]+/g, " "),
    text: [...body, "", ...signature].join("\n"),
    html: [
      ...lines.map((l) => `<p>${escapeHtml(l)}</p>`),
      ...(link ? [`<p><a href="${escapeHtml(link)}">View your order</a></p>`] : []),
      `<p>${signature.map(escapeHtml).join("<br>")}</p>`,
    ].join("\n"),
  };
}
