import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/authz";
import { ApiError, jsonError } from "@/lib/errors";
import { buildMonthlyReport, monthlyReportCsv, parseMonth } from "@/lib/reports/monthly";
import { getSettings } from "@/lib/settings";
import { dateKeyInTimeZone } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireApiUser("reports:read");
    const month = request.nextUrl.searchParams.get("month") ?? dateKeyInTimeZone(new Date()).slice(0, 7);
    try {
      parseMonth(month);
    } catch {
      throw new ApiError(400, "month must use YYYY-MM format");
    }
    const settings = await getSettings();
    const report = await buildMonthlyReport(month, settings.worker_fines.currency);

    if (request.nextUrl.searchParams.get("format") === "csv") {
      const csv = monthlyReportCsv(report);
      return new NextResponse(`\uFEFF${csv}`, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="church-report-${month}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
