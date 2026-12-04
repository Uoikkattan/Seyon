/**
 * Minimal adapter for the Resend HTTP API (https://resend.com/docs/api-reference/emails).
 * Another provider only needs another function of type EmailSender.
 */
import type { EmailContent } from "./templates";

export interface OutgoingEmail extends EmailContent {
  to: string;
  idempotencyKey: string;
}

export type SendResult = { ok: true } | { ok: false; error: string };
export type EmailSender = (message: OutgoingEmail) => Promise<SendResult>;

export function createResendSender(options: {
  apiKey: string;
  from: string;
  fetchImpl?: typeof fetch;
}): EmailSender {
  const fetchImpl = options.fetchImpl ?? fetch;
  return async (message) => {
    try {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: options.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      // The response body is not stored: it can repeat addresses.
      return response.ok ? { ok: true } : { ok: false, error: `provider responded ${response.status}` };
    } catch (error) {
      return { ok: false, error: error instanceof Error && error.name === "TimeoutError" ? "provider timed out" : "provider unreachable" };
    }
  };
}
