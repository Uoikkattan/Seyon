/** Sends one batch from the e-mail outbox. All side effects are injected. */
import type { EmailSender } from "./provider";
import { renderEmail, type EmailContext } from "./templates";

export interface OutboxRow {
  id: number;
  template: string;
  to_email: string | null;
  payload: Record<string, unknown>;
  attempts: number;
}

export interface DispatchDeps {
  claim(limit: number): Promise<OutboxRow[]>;
  finish(id: number, ok: boolean, error: string | null): Promise<void>;
  send: EmailSender;
  context: EmailContext;
}

export interface DispatchSummary {
  claimed: number;
  sent: number;
  failed: number;
  /** Delivered or rejected, but the result could not be written back. */
  unrecorded: number;
}

export async function dispatchEmails(deps: DispatchDeps, limit = 20): Promise<DispatchSummary> {
  const rows = await deps.claim(limit);
  const summary: DispatchSummary = { claimed: rows.length, sent: 0, failed: 0, unrecorded: 0 };
  for (const row of rows) {
    const content = renderEmail(row.template, row.payload ?? {}, deps.context);
    const result = !row.to_email
      ? { ok: false as const, error: "no recipient address" }
      : !content
        ? { ok: false as const, error: "message could not be built" }
        : await deps.send({ ...content, to: row.to_email, idempotencyKey: `seyon-outbox-${row.id}` });
    if (result.ok) summary.sent += 1;
    else summary.failed += 1;
    try {
      await deps.finish(row.id, result.ok, result.ok ? null : result.error);
    } catch {
      // The row stays "sending" and is retried later; the provider's idempotency key
      // stops that retry from delivering a second copy.
      summary.unrecorded += 1;
    }
  }
  return summary;
}
