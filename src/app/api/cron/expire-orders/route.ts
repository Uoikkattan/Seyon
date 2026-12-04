import { NextResponse } from "next/server";
import { checkCronRequest, expiryMinutes } from "@/lib/jobs/cron-auth";
import { createServiceClient } from "@/lib/supabase/admin";

/**
 * Cancels unpaid orders older than ORDER_EXPIRY_MINUTES and releases their stock. The
 * database function skips paid and authorised orders and records every run in job_runs.
 * Called by an external scheduler; nothing in this repository schedules it.
 */
async function run(request: Request) {
  const auth = checkCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET);
  if (auth === "not_configured") return NextResponse.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
  if (auth !== "ok") return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });

  try {
    const { data, error } = await createServiceClient().rpc("run_order_expiry", {
      p_ttl_minutes: expiryMinutes(process.env.ORDER_EXPIRY_MINUTES),
      p_limit: 100,
    });
    const result = (data ?? null) as { ok?: boolean } | null;
    if (error || !result?.ok) {
      console.error(JSON.stringify({ evt: "jobs.expiry.error", code: error?.code ?? "job_reported_failure" }));
      return NextResponse.json({ ok: false, error: "job_failed" }, { status: 500 });
    }
    console.log(JSON.stringify({ evt: "jobs.expiry", ...result }));
    return NextResponse.json(result);
  } catch (error) {
    console.error(JSON.stringify({ evt: "jobs.expiry.error", message: error instanceof Error ? error.message : "unknown" }));
    return NextResponse.json({ ok: false, error: "job_failed" }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
