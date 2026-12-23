import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Plus,
  UserPlus,
} from "lucide-react";
import { AttendanceChart, type AttendancePoint } from "@/components/dashboard/attendance-chart";
import { Badge, Card, MetricCard, PageHeader, type TrendTone } from "@/components/ui";
import { can, memberWhereForUser, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { formatDateOnly, formatDateTime, todayDateOnly } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

type Direction = "up" | "down" | "flat";

interface Stat {
  label: string;
  value: string;
  delta?: string;
  direction?: Direction;
  tone?: TrendTone;
  hint?: string;
  href?: string;
}

function compare(current: number, previous: number): { delta: string; direction: Direction; tone: TrendTone } {
  const difference = current - previous;
  if (difference === 0) return { delta: "0", direction: "flat", tone: "neutral" };
  return {
    delta: `${difference > 0 ? "+" : "−"}${Math.abs(difference).toLocaleString()}`,
    direction: difference > 0 ? "up" : "down",
    tone: difference > 0 ? "positive" : "negative",
  };
}

const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const dayNumber = new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: "UTC" });

export default async function DashboardPage() {
  const user = await requirePageUser();
  const now = new Date();
  const today = todayDateOnly();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const previousMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const memberScope = memberWhereForUser(user);

  const followUpScope =
    user.role === "dept_head"
      ? { member: { departmentId: user.departmentId ?? "__none__" } }
      : user.campusId && user.role !== "admin" && user.role !== "pastor"
        ? { OR: [{ member: { campusId: user.campusId } }, { visitor: { campusId: user.campusId } }] }
        : {};

  const visitorScope =
    user.campusId && user.role !== "admin" && user.role !== "pastor"
      ? { campusId: user.campusId }
      : {};

  const programScope =
    user.campusId && user.role !== "admin" && user.role !== "pastor"
      ? { OR: [{ campusId: user.campusId }, { campusId: null }] }
      : {};

  const [
    activeMembers,
    newMembersThisMonth,
    pendingFollowUps,
    followUpsOpenedThisMonth,
    followUpsResolvedThisMonth,
    visitorsThisMonth,
    visitorsLastMonth,
    upcomingPrograms,
    recentPrograms,
    notifications,
  ] = await Promise.all([
    prisma.member.count({ where: { AND: [memberScope, { status: "active" }] } }),
    prisma.member.count({
      where: { AND: [memberScope, { status: "active", createdAt: { gte: monthStart } }] },
    }),
    prisma.followUp.count({
      where: { AND: [followUpScope, { status: { in: ["pending", "contacted", "escalated"] } }] },
    }),
    prisma.followUp.count({ where: { AND: [followUpScope, { createdAt: { gte: monthStart } }] } }),
    prisma.followUp.count({ where: { AND: [followUpScope, { resolvedAt: { gte: monthStart } }] } }),
    prisma.visitor.count({ where: { AND: [visitorScope, { createdAt: { gte: monthStart } }] } }),
    prisma.visitor.count({
      where: { AND: [visitorScope, { createdAt: { gte: previousMonthStart, lt: monthStart } }] },
    }),
    prisma.program.findMany({
      where: { AND: [programScope, { date: { gte: today }, status: { not: "cancelled" } }] },
      include: { programType: true, campus: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 5,
    }),
    prisma.program.findMany({
      where: { AND: [programScope, { startTime: { lte: now }, status: { not: "cancelled" } }] },
      select: {
        id: true,
        name: true,
        date: true,
        startTime: true,
        programType: { select: { name: true } },
        _count: { select: { attendance: true, visits: true } },
      },
      orderBy: { startTime: "desc" },
      take: 8,
    }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  // Attended = not absent and not excused, matching the rest of the dashboard.
  const attendanceGroups = recentPrograms.length
    ? await prisma.attendance.groupBy({
        by: ["programId"],
        where: {
          programId: { in: recentPrograms.map((program) => program.id) },
          status: { not: "absent" },
          isExcused: false,
        },
        _count: { _all: true },
      })
    : [];
  const attendedByProgram = new Map(attendanceGroups.map((row) => [row.programId, row._count._all]));

  const latestProgram = recentPrograms[0] ?? null;
  const previousProgram = recentPrograms[1] ?? null;
  const latestAttended = latestProgram ? (attendedByProgram.get(latestProgram.id) ?? 0) : null;
  const previousAttended = previousProgram ? (attendedByProgram.get(previousProgram.id) ?? 0) : null;

  const chartPoints: AttendancePoint[] = [...recentPrograms]
    .reverse()
    .filter((program) => program._count.attendance > 0)
    .map((program) => ({
      id: program.id,
      label: shortDate.format(program.date),
      title: program.name,
      value: attendedByProgram.get(program.id) ?? 0,
    }));

  const visitorTrend = compare(visitorsThisMonth, visitorsLastMonth);
  const attendanceTrend =
    latestAttended !== null && previousAttended !== null
      ? compare(latestAttended, previousAttended)
      : null;

  const stats: Stat[] = [
    {
      label: "Active members",
      value: activeMembers.toLocaleString(),
      delta: newMembersThisMonth > 0 ? `+${newMembersThisMonth.toLocaleString()}` : "0",
      direction: newMembersThisMonth > 0 ? "up" : "flat",
      tone: newMembersThisMonth > 0 ? "positive" : "neutral",
      hint: "joined this month",
      href: can(user.role, "members:read") ? "/members" : undefined,
    },
    {
      label: "Open follow-ups",
      value: pendingFollowUps.toLocaleString(),
      delta: `${followUpsResolvedThisMonth.toLocaleString()} resolved`,
      direction: followUpsResolvedThisMonth > 0 ? "up" : "flat",
      tone: followUpsResolvedThisMonth > 0 ? "positive" : "neutral",
      hint: followUpsOpenedThisMonth > 0 ? `${followUpsOpenedThisMonth.toLocaleString()} opened` : "this month",
      href: can(user.role, "followups:read") ? "/followups" : undefined,
    },
    {
      label: "Visitors this month",
      value: visitorsThisMonth.toLocaleString(),
      delta: visitorTrend.delta,
      direction: visitorTrend.direction,
      tone: visitorTrend.tone,
      hint: "vs last month",
      href: can(user.role, "visitors:read") ? "/visitors" : undefined,
    },
    {
      label: "Latest attendance",
      value: latestAttended !== null ? latestAttended.toLocaleString() : "—",
      delta: attendanceTrend?.delta,
      direction: attendanceTrend?.direction ?? "flat",
      tone: attendanceTrend?.tone ?? "neutral",
      hint: attendanceTrend ? "vs previous program" : latestProgram?.name,
      href: can(user.role, "attendance:read") ? "/attendance" : undefined,
    },
  ];

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name.split(" ")[0]}`}
        description={`${formatDateOnly(today)} · Here is what is happening across the church.`}
        actions={
          <>
            {can(user.role, "attendance:manual") ? (
              <Link href="/attendance" className="btn-secondary">
                <CheckCircle2 className="h-4 w-4" /> Take attendance
              </Link>
            ) : null}
            {can(user.role, "programs:write") ? (
              <Link href="/programs" className="btn-primary">
                <Plus className="h-4 w-4" /> New program
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((stat) => (
          <MetricCard key={stat.label} {...stat} />
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="flex min-w-0 flex-col xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-sm font-semibold text-ink">Attendance trend</h2>
              <p className="mt-0.5 text-xs text-muted">
                Attended per program
                {chartPoints.length > 0 ? ` · last ${chartPoints.length} with records` : ""}
              </p>
            </div>
            {latestProgram ? (
              <span className="text-xs text-faint">
                Latest: <span className="font-medium text-ink">{latestAttended ?? 0}</span> attended
              </span>
            ) : null}
          </div>
          <div className="px-4 pb-4 pt-5 sm:px-6 sm:pb-5">
            <AttendanceChart points={chartPoints} />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-ink">Quick actions</h2>
          <div className="-mx-2 mt-3 space-y-0.5">
            {can(user.role, "members:write") ? (
              <Link
                href="/members"
                className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-ink transition duration-150 ease-out hover:bg-hover max-sm:min-h-11"
              >
                Add a member <Plus className="h-4 w-4 shrink-0 text-faint" />
              </Link>
            ) : null}
            {can(user.role, "visitors:write") ? (
              <Link
                href="/visitors"
                className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-ink transition duration-150 ease-out hover:bg-hover max-sm:min-h-11"
              >
                Register a visitor <UserPlus className="h-4 w-4 shrink-0 text-faint" />
              </Link>
            ) : null}
            {can(user.role, "followups:write") ? (
              <Link
                href="/followups"
                className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-ink transition duration-150 ease-out hover:bg-hover max-sm:min-h-11"
              >
                Work the follow-up queue <ClipboardList className="h-4 w-4 shrink-0 text-faint" />
              </Link>
            ) : null}
            {can(user.role, "programs:write") ? (
              <Link
                href="/programs"
                className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-ink transition duration-150 ease-out hover:bg-hover max-sm:min-h-11"
              >
                Manage programs &amp; QR <CalendarDays className="h-4 w-4 shrink-0 text-faint" />
              </Link>
            ) : null}
          </div>
          <p className="mt-4 border-t border-line pt-4 text-xs leading-relaxed text-muted">
            Attendance follow-ups trigger after the configured consecutive missed Sunday services. Newcomers are
            followed up within 48 hours.
          </p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="min-w-0 xl:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Upcoming programs</h2>
            {can(user.role, "programs:read") ? (
              <Link
                href="/programs"
                className="text-xs font-medium text-accent transition duration-150 ease-out hover:underline"
              >
                View all
              </Link>
            ) : null}
          </div>
          {upcomingPrograms.length === 0 ? (
            <div className="px-5 py-8 text-sm text-muted sm:px-6">
              No upcoming programs scheduled.
              {can(user.role, "programs:write") ? (
                <div className="mt-4">
                  <Link href="/programs" className="btn-primary">
                    <Plus className="h-4 w-4" /> Schedule a program
                  </Link>
                </div>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {upcomingPrograms.map((program) => (
                <li key={program.id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                  <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
                    <span className="text-[10px] font-medium uppercase leading-none tracking-wide text-muted">
                      {monthShort.format(program.date)}
                    </span>
                    <span className="mt-0.5 text-sm font-semibold leading-none">{dayNumber.format(program.date)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{program.name}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {program.programType.name} · {formatDateTime(program.startTime)}
                      {program.campus ? ` · ${program.campus.name}` : ""}
                    </p>
                  </div>
                  <Badge tone={program.qrActive ? "green" : "slate"}>
                    {program.qrActive ? "QR open" : "QR closed"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-ink">Notifications</h2>
            {pendingFollowUps > 0 && can(user.role, "followups:read") ? (
              <Link
                href="/followups"
                className="text-xs font-medium text-accent transition duration-150 ease-out hover:underline"
              >
                {pendingFollowUps} open
              </Link>
            ) : null}
          </div>
          {notifications.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted sm:px-6">You are all caught up.</p>
          ) : (
            <ul className="divide-y divide-line">
              {notifications.map((notification) => (
                <li key={notification.id} className="px-5 py-3.5 sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-ink">{notification.title ?? "Notification"}</p>
                    <span className="shrink-0 text-xs text-faint">{formatDateTime(notification.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{notification.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6 min-w-0">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <h2 className="text-sm font-semibold text-ink">Recent programs</h2>
          {can(user.role, "reports:read") ? (
            <Link
              href="/reports"
              className="text-xs font-medium text-accent transition duration-150 ease-out hover:underline"
            >
              Reports
            </Link>
          ) : null}
        </div>
        {recentPrograms.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted sm:px-6">No programs have taken place yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-mobile w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium sm:px-6">Program</th>
                  <th className="px-5 py-3 font-medium sm:px-6">Date</th>
                  <th className="px-5 py-3 font-medium sm:px-6">Attended</th>
                  <th className="px-5 py-3 font-medium sm:px-6">Visitor visits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentPrograms.slice(0, 5).map((program) => (
                  <tr key={program.id}>
                    <td className="px-5 py-3.5 sm:px-6">
                      <p className="font-medium text-ink">{program.name}</p>
                      <p className="mt-0.5 text-xs text-muted">{program.programType.name}</p>
                    </td>
                    <td data-label="Date" className="whitespace-nowrap px-5 py-3.5 text-muted sm:px-6">
                      {formatDateOnly(program.date)}
                    </td>
                    <td data-label="Attended" className="px-5 py-3.5 sm:px-6">
                      <span className="font-medium text-ink">{attendedByProgram.get(program.id) ?? 0}</span>
                      <span className="text-faint"> / {program._count.attendance} records</span>
                    </td>
                    <td data-label="Visitor visits" className="px-5 py-3.5 text-muted sm:px-6">
                      {program._count.visits}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
