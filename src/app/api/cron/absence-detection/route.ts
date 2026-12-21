import { NextResponse, type NextRequest } from "next/server";
import { runAbsenceDetection } from "@/lib/attendance/run-absence";
import { assertCronAuth, runTrackedJob } from "@/lib/cron";
import { jsonError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: NextRequest) {
  try {
    assertCronAuth(request);
    const programId = request.nextUrl.searchParams.get("programId");
    const summary = await runTrackedJob("absence-detection", () =>
      runAbsenceDetection({ programId }),
    );
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return jsonError(error);
  }
}

// Vercel Cron invokes GET; POST is kept for manual/automation callers.
export const GET = handle;
export const POST = handle;
