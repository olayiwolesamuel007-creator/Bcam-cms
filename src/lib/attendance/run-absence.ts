import type { Prisma, Program, ProgramType } from "@prisma/client";
import { computeConsecutiveAbsences } from "@/lib/attendance/absence";
import { prisma } from "@/lib/db";
import { notifyRoles } from "@/lib/notifications";
import { addDays } from "@/lib/time";

export interface AbsenceRunSummary {
  programId: string;
  programName: string;
  streakWindow: number;
  eligibleMembers: number;
  skippedInGrace: number;
  absentMarked: number;
  followUpsCreated: number;
  openFollowUpsSkipped: number;
}

type ProgramWithType = Program & { programType: ProgramType };

async function resolveTargetPrograms(programId?: string | null): Promise<ProgramWithType[]> {
  const now = new Date();

  if (programId) {
    const program = await prisma.program.findUnique({
      where: { id: programId },
      include: { programType: true },
    });
    if (!program) throw new Error("Program not found");
    return [program];
  }

  const recent = await prisma.program.findMany({
    where: {
      startTime: { lte: now },
      status: { not: "cancelled" },
      programType: { countsForAbsence: true },
    },
    include: { programType: true },
    orderBy: [{ startTime: "desc" }, { date: "desc" }],
    take: 100,
  });

  // Latest completed eligible program for each program type + campus combination.
  const latestByGroup = new Map<string, ProgramWithType>();
  for (const program of recent) {
    const groupKey = `${program.programTypeId}:${program.campusId ?? "global"}`;
    if (!latestByGroup.has(groupKey)) latestByGroup.set(groupKey, program);
  }
  return Array.from(latestByGroup.values());
}

async function processProgram(program: ProgramWithType): Promise<AbsenceRunSummary> {
  const now = new Date();
  const summary: AbsenceRunSummary = {
    programId: program.id,
    programName: program.name,
    streakWindow: program.programType.absenceThreshold,
    eligibleMembers: 0,
    skippedInGrace: 0,
    absentMarked: 0,
    followUpsCreated: 0,
    openFollowUpsSkipped: 0,
  };

  if (program.startTime.getTime() > now.getTime()) {
    return summary;
  }
  if (!program.programType.countsForAbsence) {
    return summary;
  }

  const threshold = Math.max(1, program.programType.absenceThreshold);

  // Last N eligible occurrences of this type/campus up to and including the target.
  const windowPrograms = await prisma.program.findMany({
    where: {
      programTypeId: program.programTypeId,
      campusId: program.campusId,
      status: { not: "cancelled" },
      startTime: { lte: program.startTime },
    },
    orderBy: [{ startTime: "desc" }, { date: "desc" }],
    take: threshold,
    select: { id: true, date: true, startTime: true },
  });
  const programsOldestFirst = windowPrograms.reverse();

  const members = await prisma.member.findMany({
    where: {
      status: "active",
      ...(program.campusId ? { campusId: program.campusId } : {}),
    },
    select: { id: true, joinDate: true, onboardingGraceUntil: true, campusId: true },
  });

  const eligibleMembers: typeof members = [];
  const missingAttendance: Prisma.AttendanceCreateManyInput[] = [];

  for (const member of members) {
    const graceUntil = member.onboardingGraceUntil ?? (member.joinDate ? addDays(member.joinDate, 14) : null);
    const inGrace = graceUntil ? program.date.getTime() <= graceUntil.getTime() : false;
    if (inGrace) {
      summary.skippedInGrace += 1;
      continue;
    }
    eligibleMembers.push(member);
    missingAttendance.push({
      memberId: member.id,
      programId: program.id,
      status: "absent",
      method: "auto_absent",
    });
  }
  summary.eligibleMembers = eligibleMembers.length;

  if (missingAttendance.length > 0) {
    // createMany + skipDuplicates never overwrites an existing QR/manual/excused record.
    const created = await prisma.attendance.createMany({
      data: missingAttendance,
      skipDuplicates: true,
    });
    summary.absentMarked = created.count;
  }

  if (eligibleMembers.length === 0) return summary;

  const records = await prisma.attendance.findMany({
    where: {
      programId: { in: windowPrograms.map((item) => item.id) },
      memberId: { in: eligibleMembers.map((member) => member.id) },
    },
    select: { memberId: true, programId: true, status: true, isExcused: true },
  });

  const byMember = new Map<string, Map<string, { status: string; isExcused: boolean }>>();
  for (const record of records) {
    const existing = byMember.get(record.memberId) ?? new Map();
    existing.set(record.programId, { status: record.status, isExcused: record.isExcused });
    byMember.set(record.memberId, existing);
  }

  for (const member of eligibleMembers) {
    const graceUntil = member.onboardingGraceUntil ?? (member.joinDate ? addDays(member.joinDate, 14) : null);
    // Programs inside onboarding grace do not count toward the streak.
    const countable = programsOldestFirst.filter(
      (item) => !graceUntil || item.date.getTime() > graceUntil.getTime(),
    );
    if (countable.length < threshold) continue;

    const memberRecords = byMember.get(member.id) ?? new Map();
    const streak = computeConsecutiveAbsences(countable, memberRecords);
    if (streak < threshold) continue;

    const openFollowUp = await prisma.followUp.findFirst({
      where: {
        memberId: member.id,
        reason: "absence",
        status: { in: ["pending", "contacted", "escalated"] },
      },
      select: { id: true },
    });
    if (openFollowUp) {
      summary.openFollowUpsSkipped += 1;
      continue;
    }

    try {
      const followUp = await prisma.followUp.create({
        data: {
          memberId: member.id,
          reason: "absence",
          sourceProgramId: program.id,
          dedupeKey: `absence:${member.id}:${program.id}`,
        },
      });
      summary.followUpsCreated += 1;

      await notifyRoles(
        ["followup_team", "admin"],
        {
          title: "Absence follow-up needed",
          body: `A member missed ${streak} consecutive ${program.programType.name} services. Please reach out and log the outcome.`,
          idempotencyKey: `absence_followup:${followUp.id}`,
          campusId: member.campusId,
        },
      );
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        summary.openFollowUpsSkipped += 1;
      } else {
        throw error;
      }
    }
  }

  return summary;
}

export async function runAbsenceDetection(options: { programId?: string | null } = {}) {
  const targets = await resolveTargetPrograms(options.programId);
  const summaries: AbsenceRunSummary[] = [];
  for (const program of targets) {
    summaries.push(await processProgram(program));
  }
  return {
    programsProcessed: summaries.length,
    followUpsCreated: summaries.reduce((sum, item) => sum + item.followUpsCreated, 0),
    absentMarked: summaries.reduce((sum, item) => sum + item.absentMarked, 0),
    summaries,
  };
}
