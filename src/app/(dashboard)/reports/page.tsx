import Link from "next/link";
import { CalendarRange, Download, FileText } from "lucide-react";
import { Badge, Card, EmptyState, MetricCard, PageHeader } from "@/components/ui";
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
    {
      label: "Active members",
      value: `${report.growth.activeStart} → ${report.growth.activeEnd}`,
      hint: `Net ${report.growth.netGrowth >= 0 ? "+" : "−"}${Math.abs(report.growth.netGrowth)} this month`,
    },
    { label: "New members", value: report.growth.newMembers.toLocaleString(), hint: "Joined this month" },
    {
      label: "Visitors",
      value: report.visitors.newVisitors.toLocaleString(),
      hint: `${report.visitors.returningVisits} returning visits · ${report.visitors.converted} converted`,
    },
    {
      label: "Follow-up closure",
      value: `${report.followUps.closureRate}%`,
      hint: `${report.followUps.resolved} of ${report.followUps.created} resolved`,
    },
  ];

  const engagementBands = [
    { label: "Engaged", range: "90–100", value: report.engagement.engaged, bar: "bg-chart-success" },
    { label: "Stable", range: "70–89", value: report.engagement.stable, bar: "bg-chart-accent" },
    { label: "Slipping", range: "50–69", value: report.engagement.slipping, bar: "bg-chart-warning" },
    { label: "At-risk", range: "Below 50", value: report.engagement.atRisk, bar: "bg-chart-danger" },
  ];
  const scored = report.engagement.scored;

  const maxAverage = Math.max(1, ...report.attendance.byType.map((row) => row.averageAttendance));

  const workerBands = [
    { label: "Early", value: report.workers.early, bar: "bg-chart-success" },
    { label: "On time", value: report.workers.onTime, bar: "bg-chart-accent" },
    { label: "Late", value: report.workers.late, bar: "bg-chart-warning" },
    { label: "Absent", value: report.workers.absent, bar: "bg-chart-danger" },
    { label: "Excused", value: report.workers.excused, bar: "bg-chart-muted" },
  ];
  const workerTotal = report.workers.assigned;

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
            <span className="btn-secondary cursor-not-allowed opacity-50" title="PDF export is planned for a later sprint">
              <FileText className="h-4 w-4" /> PDF (coming soon)
            </span>
          </>
        }
      />

      <Card className="mb-6 p-4 sm:p-5">
        <form method="GET" className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="w-full sm:w-56">
            <label htmlFor="report-month" className="field-label">Reporting month</label>
            <input id="report-month" type="month" name="month" defaultValue={month} className="input" />
          </div>
          <button type="submit" className="btn-primary w-full sm:w-auto">
            <CalendarRange className="h-4 w-4" /> View report
          </button>
          <p className="text-xs text-muted sm:ml-auto">Generated {new Date(report.generatedAt).toLocaleString("en-GB")}</p>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <MetricCard key={card.label} label={card.label} value={card.value} hint={card.hint} />
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Attendance by program type</h2>
          </div>
          {report.attendance.byType.length === 0 ? (
            <div className="p-5 sm:p-6">
              <EmptyState title="No programs this month" description="Attendance averages appear once programs have taken place." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-mobile w-full text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium sm:px-6">Type</th>
                    <th className="px-5 py-3 font-medium sm:px-6">Programs</th>
                    <th className="px-5 py-3 font-medium sm:px-6">Attendance</th>
                    <th className="px-5 py-3 font-medium sm:px-6">Avg / program</th>
                    <th className="px-5 py-3 font-medium sm:px-6">Visitor visits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.attendance.byType.map((row) => (
                    <tr key={row.type}>
                      <td className="px-5 py-3.5 font-medium text-ink sm:px-6">{row.type}</td>
                      <td data-label="Programs" className="px-5 py-3.5 text-muted sm:px-6">{row.programs}</td>
                      <td data-label="Attendance" className="px-5 py-3.5 text-muted sm:px-6">{row.attended}</td>
                      <td data-label="Avg / program" className="px-5 py-3.5 sm:px-6">
                        <div className="flex items-center gap-3">
                          <span className="w-10 shrink-0 font-medium text-ink">{row.averageAttendance}</span>
                          <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-surface-2 sm:block">
                            <span
                              className="block h-full rounded-full bg-accent"
                              style={{
                                width: `${Math.min(100, Math.round((row.averageAttendance / maxAverage) * 100))}%`,
                              }}
                            />
                          </span>
                        </div>
                      </td>
                      <td data-label="Visitor visits" className="px-5 py-3.5 text-muted sm:px-6">{row.visitorVisits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Engagement distribution</h2>
            <span className="text-xs text-faint">{scored} members scored</span>
          </div>
          <div className="p-5 sm:p-6">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2"
              role="img"
              aria-label={`Engagement distribution across ${scored} scored members`}
            >
              {scored > 0
                ? engagementBands
                    .filter((band) => band.value > 0)
                    .map((band) => (
                      <div
                        key={band.label}
                        className={`h-full ${band.bar}`}
                        style={{ width: `${(band.value / scored) * 100}%` }}
                        title={`${band.label}: ${band.value}`}
                      />
                    ))
                : null}
            </div>
            <ul className="mt-5 space-y-3">
              {engagementBands.map((band) => {
                const percent = scored > 0 ? Math.round((band.value / scored) * 100) : 0;
                return (
                  <li key={band.label} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${band.bar}`} aria-hidden />
                      <span className="truncate text-ink">{band.label}</span>
                      <span className="text-xs text-faint">{band.range}</span>
                    </span>
                    <span className="shrink-0 text-ink">
                      <span className="font-medium">{band.value}</span>
                      <span className="ml-1.5 text-xs text-faint">{percent}%</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            {scored === 0 ? (
              <p className="mt-5 rounded-lg bg-canvas px-4 py-3 text-xs leading-relaxed text-muted">
                No engagement scores have been computed yet. The nightly engagement job will populate this distribution once enabled.
              </p>
            ) : null}
          </div>
        </Card>

        <Card className="min-w-0">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Worker punctuality</h2>
          </div>
          <div className="p-5 sm:p-6">
            {workerTotal > 0 ? (
              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2"
                role="img"
                aria-label={`Worker punctuality across ${workerTotal} assignments`}
              >
                {workerBands
                  .filter((band) => band.value > 0)
                  .map((band) => (
                    <div
                      key={band.label}
                      className={`h-full ${band.bar}`}
                      style={{ width: `${(band.value / workerTotal) * 100}%` }}
                      title={`${band.label}: ${band.value}`}
                    />
                  ))}
              </div>
            ) : null}
            <dl className={`grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 ${workerTotal > 0 ? "mt-6" : ""}`}>
              <div>
                <dt className="text-xs text-muted">Assigned slots</dt>
                <dd className="mt-1 text-lg font-semibold leading-none text-ink">{report.workers.assigned}</dd>
              </div>
              {workerBands.map((band) => (
                <div key={band.label}>
                  <dt className="flex items-center gap-2 text-xs text-muted">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${band.bar}`} aria-hidden />
                    {band.label}
                  </dt>
                  <dd className="mt-1 text-lg font-semibold leading-none text-ink">{band.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line px-5 py-4 sm:px-6">
            <Badge tone="amber">Pending fines: {currency} {report.workers.pendingFines.toLocaleString()}</Badge>
            <Badge tone="green">Paid fines: {currency} {report.workers.paidFines.toLocaleString()}</Badge>
          </div>
        </Card>

        <Card className="min-w-0">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Follow-ups &amp; new member sources</h2>
          </div>
          <div className="grid gap-8 p-5 sm:grid-cols-2 sm:p-6">
            <div>
              <h3 className="text-xs font-medium text-muted">Follow-ups by reason</h3>
              {report.followUps.byReason.length === 0 ? (
                <p className="mt-4 text-sm text-muted">None created this month.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line text-sm">
                  {report.followUps.byReason.map((item) => (
                    <li key={item.reason} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="capitalize text-muted">{item.reason.replace(/_/g, " ")}</span>
                      <span className="font-medium text-ink">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-xs font-medium text-muted">New members by source</h3>
              {report.growth.newMembersBySource.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No new members this month.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line text-sm">
                  {report.growth.newMembersBySource.map((item) => (
                    <li key={item.source} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="capitalize text-muted">{item.source.replace(/_/g, " ")}</span>
                      <span className="font-medium text-ink">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Celebrations this month</h2>
          </div>
          {report.celebrations.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted sm:px-6">No celebrations recorded for {report.label}.</p>
          ) : (
            <ul className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
              {report.celebrations.map((celebration, index) => (
                <li
                  key={`${celebration.memberName}-${celebration.type}-${index}`}
                  className="rounded-lg border border-line bg-canvas px-4 py-3"
                >
                  <p className="text-sm font-medium text-ink">{celebration.memberName}</p>
                  <p className="mt-1 text-xs capitalize text-muted">
                    {celebration.type.replace(/_/g, " ")} · {celebration.date}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
