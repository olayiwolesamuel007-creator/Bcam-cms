import type { Prisma, Program, ProgramType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { todayDateOnly } from "@/lib/time";

export type CheckInProgram = Program & { programType: ProgramType };

/**
 * Resolves the program a QR check-in applies to.
 * With an explicit programId, the admin QR toggle is the source of truth.
 * Without one, only today's active programs are eligible.
 */
export async function resolveCheckInProgram(
  programId?: string | null,
  now: Date = new Date(),
): Promise<CheckInProgram | null> {
  if (programId) {
    return prisma.program.findFirst({
      where: { id: programId, qrActive: true, status: { not: "cancelled" } },
      include: { programType: true },
    });
  }

  const candidates = await prisma.program.findMany({
    where: {
      qrActive: true,
      status: { not: "cancelled" },
      date: todayDateOnly(),
    },
    include: { programType: true, campus: true },
    orderBy: { startTime: "asc" },
  });

  if (candidates.length === 0) return null;

  // Prefer a program whose check-in window has opened; fall back to the next one today.
  const opened = candidates.filter((program) => program.startTime.getTime() <= now.getTime());
  return opened.length > 0 ? opened[opened.length - 1] : candidates[0];
}

export function programSummary(program: CheckInProgram) {
  return {
    id: program.id,
    name: program.name,
    startTime: program.startTime.toISOString(),
    programType: program.programType.name,
  };
}

export function activeProgramWhere(now: Date = new Date()): Prisma.ProgramWhereInput {
  return {
    qrActive: true,
    status: { not: "cancelled" },
    startTime: { lte: now },
  };
}
