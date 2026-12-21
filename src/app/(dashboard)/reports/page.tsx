import Link from "next/link";
import { CalendarRange, Download, FileText, TrendingUp } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { requirePageUser } from "@/lib/authz";
import { buildMonthlyReport, parseMonth } from "@/lib/reports/monthly";
import { getSettings } from "@/lib/settings";
import { dateKeyInTimeZone } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  await requirePageUser("reports:read");
  const params = await searchParams;
  const currentMonth = dateKeyInTimeZone(new Date()).slice(0, 7);
  let month = params.month ?? currentMonth;
  try {
    parseMonth(month);
  } catch {
    month = currentMonth;
  }

  const settings = await getSettings();
  const report = await buildMonthlyReport(month, settings.worker_fines.currency);
  const currency = report.workers.currency;

  const summaryCards = [
    { label: "Active members (start → end)", value: `${report.growth.activeStart} → ${report.growth.activeEnd}`, hint: `Net ${report.growth.netGrowth >= 0 ? "+" : ""}${report.growth.netGrowth}` },
    { label: "New members", value: report.growth.newMembers, hint: "Joined this month" },
    { label: "Visitors", value: report.visitors.newVisitors, hint: `${report.visitors.returningVisits} returning visits · ${report.visitors.converted} converted` },
    { label: "Follow-up closure", value: `${report.followUps.closureRate}%`, hint: `${report.followUps.resolved} of ${report.followUps.created} resolved` },
  ];

  return (
    <>
      <PageHeader
        title="Monthly report"
        description={`Growth, attendance, engagement, worker punctuality and celebrations for ${report.label}.`}
        actions={
          <>
            <Link href={`/api/reports/monthly?month=${month}&format=csv`} className="btn-secondary" prefetch={false}>
              <Download className="h-4 w-4" /> Export CSV
            </Link>
            <span className="btn-secondary cursor-not-allowed opacity-60" title="PDF export is planned for a later sprint">
              <FileText className="h-4 w-4" /> PDF (coming soon)
            </span>
          </>
        }
      />

      <Card className="mb-4 p-3.5 sm:mb-6 sm:p-4">
        <form method="GET" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full sm:w-56">
            <label htmlFor="report-month" className="field-label">Reporting month</label>
            <input id="report-month" type="month" name="month" defaultValue={month} className="input" />
          </div>
          <button type="submit" className="btn-primary w-full sm:w-auto">
            <CalendarRange className="h-4 w-4" /> View report
          </button>
          <p className="text-xs text-slate-500 sm:ml-auto">Generated {new Date(report.generatedAt).toLocaleString("en-GB")}</p>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <Card key={card.label} className="p-4 sm:p-5">
            <p className="text-sm font-medium text-slate-500">{card.label}</p>
            <p className="mt-2 break-words text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{card.value}</p>
            <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Attendance by program type</h2>
          </div>
          {report.attendance.byType.length === 0 ? (
            <div className="p-3.5 sm:p-5">
              <EmptyState title="No programs this month" description="Attendance averages appear once programs have taken place." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-mobile w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium sm:px-5">Type</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Programs</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Attendance</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Avg / program</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Visitor visits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.attendance.byType.map((row) => (
                    <tr key={row.type}>
                      <td className="px-4 py-3 font-medium text-slate-900 sm:px-5">{row.type}</td>
                      <td data-label="Programs" className="px-4 py-3 text-slate-600 sm:px-5">{row.programs}</td>
                      <td data-label="Attendance" className="px-4 py-3 text-slate-600 sm:px-5">{row.attended}</td>
                      <td data-label="Avg / program" className="px-4 py-3 text-slate-600 sm:px-5">{row.averageAttendance}</td>
                      <td data-label="Visitor visits" className="px-4 py-3 text-slate-600 sm:px-5">{row.visitorVisits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-sm font-semibold text-slate-900">Engagement distribution</h2>
            <span className="text-xs text-slate-400">{report.engagement.scored} members scored</span>
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            {[
              { label: "Engaged (90–100)", value: report.engagement.engaged, tone: "bg-emerald-500" },
              { label: "Stable (70–89)", value: report.engagement.stable, tone: "bg-sky-500" },
              { label: "Slipping (50–69)", value: report.engagement.slipping, tone: "bg-amber-500" },
              { label: "At-risk (<50)", value: report.engagement.atRisk, tone: "bg-rose-500" },
            ].map((band) => {
              const percent = report.engagement.scored > 0 ? Math.round((band.value / report.engagement.scored) * 100) : 0;
              return (
                <div key={band.label}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="text-slate-700">{band.label}</span>
                    <span className="font-medium text-slate-900">{band.value} <span className="font-normal text-slate-400">({percent}%)</span></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${band.tone}`} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
            {report.engagement.scored === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
                No engagement scores have been computed yet. The nightly engagement job will populate this distribution once enabled.
              </p>
            ) : null}
          </div>
        </Card>

        <Card>
          <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-sm font-semibold text-slate-900">Worker punctuality</h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-3 sm:gap-3 sm:p-5">
            {[
              ["Assigned slots", report.workers.assigned],
              ["Early", report.workers.early],
              ["On time", report.workers.onTime],
              ["Late", report.workers.late],
              ["Absent", report.workers.absent],
              ["Excused", report.workers.excused],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-0.5 text-xl font-semibold text-slate-900">{value}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3.5 text-sm sm:px-5 sm:py-4">
            <Badge tone="amber">Pending fines: {currency} {report.workers.pendingFines.toLocaleString()}</Badge>
            <Badge tone="green">Paid fines: {currency} {report.workers.paidFines.toLocaleString()}</Badge>
          </div>
        </Card>

        <Card>
          <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-sm font-semibold text-slate-900">Follow-ups &amp; new member sources</h2>
          </div>
          <div className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Follow-ups by reason</h3>
              {report.followUps.byReason.length === 0 ? (
                <p className="text-sm text-slate-500">None created this month.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {report.followUps.byReason.map((item) => (
                    <li key={item.reason} className="flex justify-between gap-3">
                      <span className="capitalize text-slate-600">{item.reason.replace(/_/g, " ")}</span>
                      <span className="font-medium text-slate-900">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">New members by source</h3>
              {report.growth.newMembersBySource.length === 0 ? (
                <p className="text-sm text-slate-500">No new members this month.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {report.growth.newMembersBySource.map((item) => (
                    <li key={item.source} className="flex justify-between gap-3">
                      <span className="capitalize text-slate-600">{item.source.replace(/_/g, " ")}</span>
                      <span className="font-medium text-slate-900">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-sm font-semibold text-slate-900">Celebrations this month</h2>
          </div>
          {report.celebrations.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5">No celebrations recorded for {report.label}.</p>
          ) : (
            <ul className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
              {report.celebrations.map((celebration, index) => (
                <li key={`${celebration.memberName}-${celebration.type}-${index}`} className="rounded-xl border border-slate-200 px-4 py-3">
                  <p className="text-sm font-medium text-slate-900">{celebration.memberName}</p>
                  <p className="mt-0.5 text-xs capitalize text-slate-500">{celebration.type.replace(/_/g, " ")} · {celebration.date}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
