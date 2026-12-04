import { NextResponse } from "next/server";
import { dispatchEmails, type OutboxRow } from "@/lib/email/dispatch";
import { createResendSender } from "@/lib/email/provider";
import { checkCronRequest } from "@/lib/jobs/cron-auth";
import { getSiteSettings } from "@/lib/settings-source";
import { siteConfig } from "@/lib/site-config";
import { createServiceClient } from "@/lib/supabase/admin";

/**
 * Sends queued e-mails. Called by an external scheduler with the CRON_SECRET bearer
 * token; nothing in this repository schedules it. Rows are only claimed when a provider
 * is configured, so an unconfigured site never marks a message as handled.
 */
async function run(request: Request) {
  const auth = checkCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET);
  if (auth === "not_configured") return NextResponse.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
  if (auth !== "ok") return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });

  const apiKey = process.env.EMAIL_PROVIDER_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return NextResponse.json({ ok: false, error: "email_not_configured" }, { status: 503 });

  try {
    const client = createServiceClient();
    const settings = await getSiteSettings();
    const summary = await dispatchEmails({
      claim: async (limit) => {
        const { data, error } = await client.rpc("claim_email_batch", { p_limit: limit });
        if (error) throw new Error(`claim failed (${error.code})`);
        return (data ?? []) as OutboxRow[];
      },
      finish: async (id, ok, message) => {
        const { error } = await client.rpc("finish_email", { p_id: id, p_ok: ok, p_error: message });
        if (error) throw new Error(`finish failed (${error.code})`);
      },
      send: createResendSender({ apiKey, from }),
      context: { storeName: settings.storeName, siteUrl: siteConfig.siteUrl, contactEmail: settings.contactEmail },
    });
    console.log(JSON.stringify({ evt: "jobs.email", ...summary }));
    const ok = summary.failed === 0 && summary.unrecorded === 0;
    return NextResponse.json({ ok, ...summary }, { status: ok ? 200 : 502 });
  } catch (error) {
    console.error(JSON.stringify({ evt: "jobs.email.error", message: error instanceof Error ? error.message : "unknown" }));
    return NextResponse.json({ ok: false, error: "job_failed" }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
