import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  HeartHandshake,
  Plus,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";
import { can, memberWhereForUser, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { formatDateOnly, formatDateTime, todayDateOnly } from "@/lib/time";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePageUser();
  const today = todayDateOnly();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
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

  const [activeMembers, pendingFollowUps, newVisitors, upcomingPrograms, recentPrograms, notifications] =
    await Promise.all([
      prisma.member.count({ where: { AND: [memberScope, { status: "active" }] } }),
      prisma.followUp.count({
        where: { AND: [followUpScope, { status: { in: ["pending", "contacted", "escalated"] } }] },
      }),
      prisma.visitor.count({ where: { AND: [visitorScope, { createdAt: { gte: monthStart } }] } }),
      prisma.program.findMany({
        where: { AND: [programScope, { date: { gte: today }, status: { not: "cancelled" } }] },
        include: { programType: true, campus: true },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        take: 5,
      }),
      prisma.program.findMany({
        where: { AND: [programScope, { startTime: { lte: new Date() }, status: { not: "cancelled" } }] },
        include: {
          programType: true,
          campus: true,
          _count: { select: { attendance: true, visits: true } },
        },
        orderBy: { startTime: "desc" },
        take: 4,
      }),
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
    ]);

  // Attendance summary for the most recent program (attended = not absent and not excused).
  const latestProgram = recentPrograms[0] ?? null;
  const latestAttended = latestProgram
    ? await prisma.attendance.count({
        where: { programId: latestProgram.id, status: { not: "absent" }, isExcused: false },
      })
    : 0;

  const stats = [
    {
      label: "Active members",
      value: activeMembers,
      icon: Users,
      href: can(user.role, "members:read") ? "/members" : undefined,
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Open follow-ups",
      value: pendingFollowUps,
      icon: ClipboardList,
      href: can(user.role, "followups:read") ? "/followups" : undefined,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Visitors this month",
      value: newVisitors,
      icon: UserPlus,
      href: can(user.role, "visitors:read") ? "/visitors" : undefined,
      tone: "bg-sky-50 text-sky-700",
    },
    {
      label: latestProgram ? `Attended · ${latestProgram.name}` : "Latest attendance",
      value: latestProgram ? latestAttended : "—",
      icon: CheckCircle2,
      href: can(user.role, "attendance:read") ? "/attendance" : undefined,
      tone: "bg-emerald-50 text-emerald-700",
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
        {stats.map((stat) => {
          const Icon = stat.icon;
          const content = (
            <Card className="h-full p-4 transition hover:border-indigo-200 hover:shadow-md sm:p-5">
              <div className="flex items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-snug text-slate-500 sm:text-sm">{stat.label}</p>
                  <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 sm:mt-2 sm:text-3xl">{stat.value}</p>
                </div>
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10", stat.tone)}>
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
              </div>
            </Card>
          );
          return stat.href ? (
            <Link key={stat.label} href={stat.href} className="block">
              {content}
            </Link>
          ) : (
            <div key={stat.label}>{content}</div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Upcoming programs</h2>
            </div>
            {can(user.role, "programs:read") ? (
              <Link href="/programs" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
          {upcomingPrograms.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5 sm:py-10">
              No upcoming programs scheduled.
              {can(user.role, "programs:write") ? (
                <div className="mt-3">
                  <Link href="/programs" className="btn-primary">
                    <Plus className="h-4 w-4" /> Schedule a program
                  </Link>
                </div>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcomingPrograms.map((program) => (
                <li key={program.id} className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
                  <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-indigo-50 text-indigo-800 sm:h-11 sm:w-11">
                    <span className="text-[10px] font-semibold uppercase leading-none">
                      {new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(program.date)}
                    </span>
                    <span className="text-base font-semibold leading-tight">
                      {new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: "UTC" }).format(program.date)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{program.name}</p>
                    <p className="truncate text-xs text-slate-500">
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

        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-2">
              <HeartHandshake className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
            </div>
            {pendingFollowUps > 0 && can(user.role, "followups:read") ? (
              <Link href="/followups" className="text-xs font-medium text-indigo-700 hover:underline">
                {pendingFollowUps} open
              </Link>
            ) : null}
          </div>
          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5 sm:py-10">You are all caught up.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.map((notification) => (
                <li key={notification.id} className="px-4 py-3.5 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-slate-900">{notification.title ?? "Notification"}</p>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatDateTime(notification.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{notification.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent programs</h2>
            {can(user.role, "reports:read") ? (
              <Link href="/reports" className="text-xs font-medium text-indigo-700 hover:underline">
                Reports
              </Link>
            ) : null}
          </div>
          {recentPrograms.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5 sm:py-10">No programs have taken place yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-mobile w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium sm:px-5">Program</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Date</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Records</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Visitors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPrograms.map((program) => (
                    <tr key={program.id}>
                      <td className="px-4 py-3 sm:px-5">
                        <p className="font-medium text-slate-900">{program.name}</p>
                        <p className="text-xs text-slate-500">{program.programType.name}</p>
                      </td>
                      <td data-label="Date" className="whitespace-nowrap px-4 py-3 text-slate-600 sm:px-5">{formatDateOnly(program.date)}</td>
                      <td data-label="Attendance records" className="px-4 py-3 text-slate-600 sm:px-5">{program._count.attendance}</td>
                      <td data-label="Visitor visits" className="px-4 py-3 text-slate-600 sm:px-5">{program._count.visits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900">Quick actions</h2>
          <div className="mt-4 space-y-2">
            {can(user.role, "members:write") ? (
              <Link href="/members" className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/50 max-sm:min-h-11">
                Add a member <Plus className="h-4 w-4 text-indigo-600" />
              </Link>
            ) : null}
            {can(user.role, "visitors:write") ? (
              <Link href="/visitors" className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/50 max-sm:min-h-11">
                Register a visitor <UserPlus className="h-4 w-4 text-indigo-600" />
              </Link>
            ) : null}
            {can(user.role, "followups:write") ? (
              <Link href="/followups" className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/50 max-sm:min-h-11">
                Work the follow-up queue <ClipboardList className="h-4 w-4 text-indigo-600" />
              </Link>
            ) : null}
            {can(user.role, "programs:write") ? (
              <Link href="/programs" className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/50 max-sm:min-h-11">
                Manage programs &amp; QR <CalendarDays className="h-4 w-4 text-indigo-600" />
              </Link>
            ) : null}
          </div>
          <p className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
            Attendance follow-ups trigger after the configured consecutive missed Sunday services. Newcomers are
            followed up within 48 hours.
          </p>
        </Card>
      </div>
    </>
  );
}
