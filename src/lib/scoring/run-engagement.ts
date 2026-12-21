import { prisma } from "@/lib/db";
import { computeEngagementScore } from "@/lib/scoring/engagement";
import { getSettings } from "@/lib/settings";
import { addDays, todayDateOnly } from "@/lib/time";

const WINDOW_DAYS = 90;

export async function runEngagementScoring() {
  const settings = await getSettings();
  const now = new Date();
  const today = todayDateOnly();
  const windowStart = addDays(today, -WINDOW_DAYS);

  const [programs, members] = await Promise.all([
    prisma.program.findMany({
      where: { date: { gte: windowStart }, status: { not: "cancelled" } },
      select: { id: true, programTypeId: true, date: true, startTime: true },
      orderBy: { startTime: "asc" },
    }),
    prisma.member.findMany({
      where: { status: "active" },
      select: { id: true, joinDate: true },
    }),
  ]);

  const programIds = programs.map((program) => program.id);
  const attendance = programIds.length
    ? await prisma.attendance.findMany({
        where: {
          programId: { in: programIds },
          isExcused: false,
          status: { not: "absent" },
        },
        select: { memberId: true, programId: true, status: true, isExcused: true },
      })
    : [];

  const attendanceByMember = new Map<string, typeof attendance>();
  for (const record of attendance) {
    const list = attendanceByMember.get(record.memberId) ?? [];
    list.push(record);
    attendanceByMember.set(record.memberId, list);
  }

  let computed = 0;
  for (const member of members) {
    const result = computeEngagementScore({
      programs,
      attendance: attendanceByMember.get(member.id) ?? [],
      weights: settings.engagement_weights,
      joinDate: member.joinDate,
      now,
    });

    await prisma.engagementScore.upsert({
      where: { memberId: member.id },
      create: {
        memberId: member.id,
        score: result.score,
        recencyDays: result.recencyDays,
        attendanceRate: result.attendanceRate,
        streak: result.streak,
        computedAt: now,
      },
      update: {
        score: result.score,
        recencyDays: result.recencyDays,
        attendanceRate: result.attendanceRate,
        streak: result.streak,
        computedAt: now,
      },
    });
    computed += 1;
  }

  return { membersScored: computed, programsInWindow: programs.length, windowDays: WINDOW_DAYS };
}
