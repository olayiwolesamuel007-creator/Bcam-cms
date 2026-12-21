import { prisma } from "@/lib/db";
import { notifyRoles } from "@/lib/notifications";
import { getSettings } from "@/lib/settings";

export interface WorkerPunctualitySummary {
  programId: string;
  assignmentsChecked: number;
  disciplinesCreated: number;
  skippedExisting: number;
}

async function processProgram(programId: string): Promise<WorkerPunctualitySummary> {
  const summary: WorkerPunctualitySummary = {
    programId,
    assignmentsChecked: 0,
    disciplinesCreated: 0,
    skippedExisting: 0,
  };
  const program = await prisma.program.findUnique({
    where: { id: programId },
    include: { programType: true },
  });
  if (!program) throw new Error("Program not found");
  if (program.status === "cancelled") return summary;

  const settings = await getSettings();
  const assignments = await prisma.workerAssignment.findMany({
    where: { programId },
    include: {
      member: { select: { id: true, firstName: true, lastName: true, campusId: true } },
    },
  });

  const seen = new Set<string>();
  for (const assignment of assignments) {
    if (seen.has(assignment.memberId)) continue;
    seen.add(assignment.memberId);
    summary.assignmentsChecked += 1;

    let attendance = await prisma.attendance.findUnique({
      where: { memberId_programId: { memberId: assignment.memberId, programId } },
    });

    if (!attendance) {
      attendance = await prisma.attendance.create({
        data: {
          memberId: assignment.memberId,
          programId,
          status: "absent",
          method: "auto_absent",
        },
      });
    }
    if (attendance.isExcused) continue;

    let violation: "late" | "absent" | null = null;
    if (attendance.status === "late") violation = "late";
    else if (attendance.status === "absent") violation = "absent";
    if (!violation) continue;

    const dedupeKey = `worker_discipline:${assignment.memberId}:${programId}:${violation}`;
    const existing = await prisma.workerDiscipline.findUnique({ where: { dedupeKey }, select: { id: true } });
    if (existing) {
      summary.skippedExisting += 1;
      continue;
    }

    const amount = violation === "late" ? settings.worker_fines.late : settings.worker_fines.absent;
    const reason =
      violation === "late"
        ? `Automatically flagged late for ${program.name} (arrival after the punctuality grace window).`
        : `No check-in recorded for ${program.name} as an assigned worker.`;

    try {
      const discipline = await prisma.workerDiscipline.create({
        data: {
          memberId: assignment.memberId,
          programId,
          violation,
          action: "fine",
          reason,
          amount,
          status: "pending",
          dedupeKey,
        },
      });
      summary.disciplinesCreated += 1;

      await notifyRoles(["worker_coordinator", "admin"], {
        title: violation === "late" ? "Worker late" : "Worker absent",
        body: `${assignment.member.firstName} ${assignment.member.lastName} was marked ${violation} for ${program.name}. Fine: ${settings.worker_fines.currency} ${amount.toLocaleString()}.`,
        idempotencyKey: `worker_discipline:${discipline.id}`,
        campusId: assignment.member.campusId,
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") summary.skippedExisting += 1;
      else throw error;
    }
  }

  return summary;
}

export async function runWorkerPunctuality(options: { programId?: string | null } = {}) {
  const now = new Date();
  let targetIds: string[];

  if (options.programId) {
    targetIds = [options.programId];
  } else {
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const recent = await prisma.program.findMany({
      where: {
        status: { not: "cancelled" },
        startTime: { lte: now, gte: fourteenDaysAgo },
      },
      select: { id: true, startTime: true, endTime: true },
      orderBy: { startTime: "desc" },
    });
    // Only process programs that have ended (or started at least 3 hours ago if no end time).
    targetIds = recent
      .filter((program) => {
        const finish = program.endTime ?? new Date(program.startTime.getTime() + 3 * 60 * 60 * 1000);
        return finish.getTime() <= now.getTime();
      })
      .map((program) => program.id);
  }

  const summaries: WorkerPunctualitySummary[] = [];
  for (const programId of targetIds) {
    summaries.push(await processProgram(programId));
  }
  return {
    programsProcessed: summaries.length,
    assignmentsChecked: summaries.reduce((sum, item) => sum + item.assignmentsChecked, 0),
    disciplinesCreated: summaries.reduce((sum, item) => sum + item.disciplinesCreated, 0),
    skippedExisting: summaries.reduce((sum, item) => sum + item.skippedExisting, 0),
    summaries,
  };
}
