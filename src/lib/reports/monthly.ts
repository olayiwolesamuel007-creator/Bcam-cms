import { prisma } from "@/lib/db";

export interface MonthlyReport {
  month: string;
  label: string;
  generatedAt: string;
  growth: {
    activeStart: number;
    activeEnd: number;
    netGrowth: number;
    newMembers: number;
    newMembersBySource: Array<{ source: string; count: number }>;
  };
  visitors: {
    newVisitors: number;
    returningVisits: number;
    converted: number;
  };
  attendance: {
    totalPrograms: number;
    byType: Array<{ type: string; programs: number; attended: number; averageAttendance: number; visitorVisits: number }>;
  };
  engagement: {
    engaged: number;
    stable: number;
    slipping: number;
    atRisk: number;
    scored: number;
  };
  followUps: {
    created: number;
    resolved: number;
    closureRate: number;
    byReason: Array<{ reason: string; count: number }>;
  };
  workers: {
    assigned: number;
    early: number;
    onTime: number;
    late: number;
    absent: number;
    excused: number;
    pendingFines: number;
    paidFines: number;
    currency: string;
  };
  celebrations: Array<{ memberName: string; type: string; date: string }>;
}

export function parseMonth(month: string): { start: Date; end: Date; label: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new Error("Month must use YYYY-MM format");
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) throw new Error("Month must use YYYY-MM format");
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1));
  const label = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(start);
  return { start, end, label };
}

export async function buildMonthlyReport(month: string, currency = "NGN"): Promise<MonthlyReport> {
  const { start, end, label } = parseMonth(month);

  const [
    activeStart,
    activeEnd,
    newMemberRows,
    newVisitors,
    returningVisits,
    converted,
    programs,
    engaged,
    stable,
    slipping,
    atRisk,
    followUpsCreatedRows,
    followUpsResolved,
    disciplines,
    celebrations,
  ] = await Promise.all([
    prisma.member.count({ where: { status: "active", joinDate: { lt: start } } }),
    prisma.member.count({ where: { status: "active", joinDate: { lt: end } } }),
    prisma.member.findMany({
      where: { joinDate: { gte: start, lt: end } },
      select: { source: true },
    }),
    prisma.visitor.count({ where: { createdAt: { gte: start, lt: end } } }),
    prisma.visitorVisit.count({
      where: { visitDate: { gte: start, lt: end }, visitor: { createdAt: { lt: start } } },
    }),
    prisma.visitor.count({
      where: { convertedToMemberId: { not: null }, updatedAt: { gte: start, lt: end } },
    }),
    prisma.program.findMany({
      where: { date: { gte: start, lt: end }, status: { not: "cancelled" } },
      select: {
        id: true,
        programType: { select: { name: true } },
        attendance: { select: { status: true, isExcused: true } },
        _count: { select: { visits: true } },
      },
    }),
    prisma.engagementScore.count({ where: { score: { gte: 90 } } }),
    prisma.engagementScore.count({ where: { score: { gte: 70, lt: 90 } } }),
    prisma.engagementScore.count({ where: { score: { gte: 50, lt: 70 } } }),
    prisma.engagementScore.count({ where: { score: { lt: 50 } } }),
    prisma.followUp.groupBy({
      by: ["reason"],
      where: { createdAt: { gte: start, lt: end } },
      _count: { _all: true },
    }),
    prisma.followUp.count({
      where: { createdAt: { gte: start, lt: end }, status: { in: ["resolved", "closed"] } },
    }),
    prisma.workerDiscipline.findMany({
      where: { createdAt: { gte: start, lt: end } },
      select: { action: true, status: true, amount: true },
    }),
    prisma.celebration.findMany({
      where: { date: { gte: start, lt: end } },
      include: { member: { select: { firstName: true, lastName: true } } },
      orderBy: { date: "asc" },
    }),
  ]);

  const sourceCounts = new Map<string, number>();
  for (const row of newMemberRows) {
    const source = row.source?.trim() || "unknown";
    sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);
  }
  const newMembersBySource = Array.from(sourceCounts.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count);

  const byTypeMap = new Map<string, { programs: number; attended: number; visitorVisits: number }>();
  for (const program of programs) {
    const current = byTypeMap.get(program.programType.name) ?? { programs: 0, attended: 0, visitorVisits: 0 };
    current.programs += 1;
    current.attended += program.attendance.filter((record) => !record.isExcused && record.status !== "absent").length;
    current.visitorVisits += program._count.visits;
    byTypeMap.set(program.programType.name, current);
  }
  const byType = Array.from(byTypeMap.entries()).map(([type, value]) => ({
    type,
    programs: value.programs,
    attended: value.attended,
    averageAttendance: value.programs > 0 ? Math.round((value.attended / value.programs) * 10) / 10 : 0,
    visitorVisits: value.visitorVisits,
  }));

  const programIds = programs.map((program) => program.id);
  let workerCounts = { assigned: 0, early: 0, onTime: 0, late: 0, absent: 0, excused: 0 };
  if (programIds.length > 0) {
    const [assignments, workerAttendance] = await Promise.all([
      prisma.workerAssignment.findMany({ where: { programId: { in: programIds } }, select: { memberId: true, programId: true } }),
      prisma.attendance.findMany({
        where: { programId: { in: programIds }, member: { isWorker: true } },
        select: { memberId: true, programId: true, status: true, isExcused: true },
      }),
    ]);
    const attendanceMap = new Map(workerAttendance.map((record) => [`${record.memberId}:${record.programId}`, record]));
    const assignmentKeys = new Set<string>();
    for (const assignment of assignments) {
      const key = `${assignment.memberId}:${assignment.programId}`;
      if (assignmentKeys.has(key)) continue;
      assignmentKeys.add(key);
      workerCounts.assigned += 1;
      const record = attendanceMap.get(key);
      if (!record || (!record.isExcused && record.status === "absent")) {
        workerCounts.absent += 1;
      } else if (record.isExcused) {
        workerCounts.excused += 1;
      } else if (record.status === "late") {
        workerCounts.late += 1;
      } else if (record.status === "early") {
        workerCounts.early += 1;
      } else {
        workerCounts.onTime += 1;
      }
    }
  }
  workerCounts = { ...workerCounts };

  const pendingFines = disciplines
    .filter((item) => item.action === "fine" && item.status === "pending")
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const paidFines = disciplines
    .filter((item) => item.action === "fine" && item.status === "paid")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const followUpsCreated = followUpsCreatedRows.reduce((sum, row) => sum + row._count._all, 0);
  const followUpsByReason = followUpsCreatedRows
    .map((row) => ({ reason: row.reason, count: row._count._all }))
    .sort((a, b) => b.count - a.count);

  const scored = engaged + stable + slipping + atRisk;

  return {
    month,
    label,
    generatedAt: new Date().toISOString(),
    growth: {
      activeStart,
      activeEnd,
      netGrowth: activeEnd - activeStart,
      newMembers: newMemberRows.length,
      newMembersBySource,
    },
    visitors: { newVisitors, returningVisits, converted },
    attendance: { totalPrograms: programs.length, byType },
    engagement: { engaged, stable, slipping, atRisk, scored },
    followUps: {
      created: followUpsCreated,
      resolved: followUpsResolved,
      closureRate: followUpsCreated > 0 ? Math.round((followUpsResolved / followUpsCreated) * 1000) / 10 : 0,
      byReason: followUpsByReason,
    },
    workers: { ...workerCounts, pendingFines, paidFines, currency },
    celebrations: celebrations.map((celebration) => ({
      memberName: `${celebration.member.firstName} ${celebration.member.lastName}`.trim(),
      type: celebration.type,
      date: celebration.date.toISOString().slice(0, 10),
    })),
  };
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function monthlyReportCsv(report: MonthlyReport): string {
  const rows: Array<Array<string | number>> = [
    ["Monthly Church Growth Report", report.label],
    ["Generated at", report.generatedAt],
    [],
    ["Growth", ""],
    ["Active members at start", report.growth.activeStart],
    ["Active members at end", report.growth.activeEnd],
    ["Net growth", report.growth.netGrowth],
    ["New members", report.growth.newMembers],
    ...report.growth.newMembersBySource.map((item) => [`New members from ${item.source}`, item.count] as Array<string | number>),
    [],
    ["Visitors", ""],
    ["New visitors", report.visitors.newVisitors],
    ["Returning visits", report.visitors.returningVisits],
    ["Converted visitors", report.visitors.converted],
    [],
    ["Attendance by program type", "Programs", "Attended", "Average attendance", "Visitor visits"],
    ...report.attendance.byType.map((row) => [row.type, row.programs, row.attended, row.averageAttendance, row.visitorVisits]),
    [],
    ["Engagement distribution", ""],
    ["Engaged (90-100)", report.engagement.engaged],
    ["Stable (70-89)", report.engagement.stable],
    ["Slipping (50-69)", report.engagement.slipping],
    ["At-risk (<50)", report.engagement.atRisk],
    [],
    ["Worker punctuality", ""],
    ["Assigned worker slots", report.workers.assigned],
    ["Early", report.workers.early],
    ["On time", report.workers.onTime],
    ["Late", report.workers.late],
    ["Absent", report.workers.absent],
    ["Excused", report.workers.excused],
    [`Pending fines (${report.workers.currency})`, report.workers.pendingFines],
    [`Paid fines (${report.workers.currency})`, report.workers.paidFines],
    [],
    ["Follow-ups", ""],
    ["Created", report.followUps.created],
    ["Resolved", report.followUps.resolved],
    ["Closure rate (%)", report.followUps.closureRate],
    ...report.followUps.byReason.map((item) => [`Follow-ups: ${item.reason}`, item.count] as Array<string | number>),
    [],
    ["Celebrations", "Type", "Date"],
    ...report.celebrations.map((item) => [item.memberName, item.type, item.date]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
