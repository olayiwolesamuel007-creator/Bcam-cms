import { NextResponse, type NextRequest } from "next/server";
import { assertCronAuth, runTrackedJob } from "@/lib/cron";
import { jsonError } from "@/lib/errors";
import { runVisitorConversion } from "@/lib/visitors/run-lifecycle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: NextRequest) {
  try {
    assertCronAuth(request);
    const summary = await runTrackedJob("visitor-conversion", () => runVisitorConversion());
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return jsonError(error);
  }
}

export const GET = handle;
export const POST = handle;
