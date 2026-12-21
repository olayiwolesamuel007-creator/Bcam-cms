import { NextResponse, type NextRequest } from "next/server";
import { assertCronAuth, runTrackedJob } from "@/lib/cron";
import { jsonError } from "@/lib/errors";
import { runEngagementScoring } from "@/lib/scoring/run-engagement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: NextRequest) {
  try {
    assertCronAuth(request);
    const summary = await runTrackedJob("engagement-score", () => runEngagementScoring());
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return jsonError(error);
  }
}

export const GET = handle;
export const POST = handle;
