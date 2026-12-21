import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { can, memberWhereForUser, requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { classifyWorkerCheckIn, isWorkerQrBlocked } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  memberId: z.string().uuid(),
  programId: z.string().uuid(),
  status: z.enum(["present", "early", "on_time", "late", "absent"]).optional(),
  isExcused: z.boolean().optional(),
  excuseReason: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("attendance:manual");
    const body = schema.parse(await request.json());
    if (!body.status && !body.isExcused) {
      throw new ApiError(400, "Provide a status or mark the absence as excused");
    }

    const member = await prisma.member.findFirst({
      where: { AND: [{ id: body.memberId }, memberWhereForUser(user)] },
    });
    if (!member) throw new ApiError(404, "Member not found in your scope");

    const program = await prisma.program.findUnique({
      where: { id: body.programId },
      include: { programType: true },
    });
    if (!program) throw new ApiError(404, "Program not found");
    if (user.campusId && program.campusId && program.campusId !== user.campusId && user.role !== "admin" && user.role !== "pastor") {
      throw new ApiError(403, "Program is outside your campus scope");
    }

    const existing = await prisma.attendance.findUnique({
      where: { memberId_programId: { memberId: member.id, programId: program.id } },
    });

    if (body.isExcused) {
      if (!can(user.role, "attendance:excuse")) {
        throw new ApiError(403, "Only an administrator can mark an absence as excused");
      }
      if (!body.excuseReason) {
        throw new ApiError(400, "An excuse reason is required");
      }

      const attendance = await prisma.attendance.upsert({
        where: { memberId_programId: { memberId: member.id, programId: program.id } },
        create: {
          memberId: member.id,
          programId: program.id,
          status: "absent",
          method: "manual",
          isExcused: true,
          excuseReason: body.excuseReason,
          notes: body.notes ?? null,
          markedBy: user.id,
        },
        update: {
          status: "absent",
          method: "manual",
          checkInTime: null,
          isExcused: true,
          excuseReason: body.excuseReason,
          notes: body.notes ?? null,
          markedBy: user.id,
        },
      });

      await writeAuditLog({
        userId: user.id,
        action: "attendance.excuse",
        entity: "Attendance",
        entityId: attendance.id,
        meta: { memberId: member.id, programId: program.id, excuseReason: body.excuseReason },
      });

      return NextResponse.json(attendance);
    }

    if (existing?.isExcused && !can(user.role, "attendance:excuse")) {
      throw new ApiError(403, "This absence was excused by an administrator and can only be changed by an administrator");
    }

    const now = new Date();
    let status = body.status;
    let checkInTime: Date | null = null;

    if (status !== "absent") {
      checkInTime = now;
      if (!status) {
        const assignment = member.isWorker
          ? await prisma.workerAssignment.findFirst({ where: { memberId: member.id, programId: program.id } })
          : null;
        if (assignment) {
          // After the QR cutoff, manual marking is allowed but always flagged late.
          status = isWorkerQrBlocked(now, program.startTime, program.programType.workerQrCutoffMinutes)
            ? "late"
            : (() => {
                const timing = classifyWorkerCheckIn(now, program.startTime, {
                  graceMinutes: program.programType.workerGraceMinutes,
                  cutoffMinutes: program.programType.workerQrCutoffMinutes,
                });
                return timing === "blocked" ? "late" : timing;
              })();
        } else {
          status = "present";
        }
      }
    }

    const attendance = await prisma.attendance.upsert({
      where: { memberId_programId: { memberId: member.id, programId: program.id } },
      create: {
        memberId: member.id,
        programId: program.id,
        status: status ?? "present",
        method: "manual",
        checkInTime,
        isExcused: false,
        notes: body.notes ?? null,
        markedBy: user.id,
      },
      update: {
        status: status ?? "present",
        method: "manual",
        checkInTime,
        isExcused: false,
        excuseReason: null,
        notes: body.notes ?? existing?.notes ?? null,
        markedBy: user.id,
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "attendance.manual_mark",
      entity: "Attendance",
      entityId: attendance.id,
      meta: { memberId: member.id, programId: program.id, status: attendance.status },
    });

    return NextResponse.json(attendance);
  } catch (error) {
    return jsonError(error);
  }
}
