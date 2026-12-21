import { NextResponse, type NextRequest } from "next/server";
import { assertCronAuth, runTrackedJob } from "@/lib/cron";
import { jsonError } from "@/lib/errors";
import { notifyRoles } from "@/lib/notifications";
import { buildMonthlyReport } from "@/lib/reports/monthly";
import { getSettings } from "@/lib/settings";
import { dateToKey, todayDateOnly } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: NextRequest) {
  try {
    assertCronAuth(request);
    const summary = await runTrackedJob("monthly-report", async () => {
      const today = todayDateOnly();
      const previousMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
      const month = dateToKey(previousMonth).slice(0, 7);
      const settings = await getSettings();
      const report = await buildMonthlyReport(month, settings.worker_fines.currency);

      await notifyRoles(["admin", "pastor"], {
        title: `Monthly report ready · ${report.label}`,
        body: `Active members ${report.growth.activeStart}→${report.growth.activeEnd} (net ${report.growth.netGrowth >= 0 ? "+" : ""}${report.growth.netGrowth}), ${report.visitors.newVisitors} new visitors, follow-up closure ${report.followUps.closureRate}%. Open Reports → ${month}.`,
        idempotencyKey: `monthly_report:${month}`,
      });

      return {
        month,
        label: report.label,
        activeEnd: report.growth.activeEnd,
        netGrowth: report.growth.netGrowth,
        newVisitors: report.visitors.newVisitors,
        followUpClosureRate: report.followUps.closureRate,
        atRisk: report.engagement.atRisk,
      };
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return jsonError(error);
  }
}

export const GET = handle;
export const POST = handle;
