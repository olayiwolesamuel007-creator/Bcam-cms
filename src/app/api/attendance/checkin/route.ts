import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { resolveCheckInProgram } from "@/lib/programs";
import { hashToken } from "@/lib/security";
import { classifyWorkerCheckIn, isWorkerQrBlocked } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  deviceToken: z.string().min(20).max(256),
  programId: z.string().uuid().optional().nullable(),
});

function displayName(person: { firstName: string; lastName?: string | null }) {
  return [person.firstName, person.lastName].filter(Boolean).join(" ");
}

export async function POST(request: NextRequest) {
  try {
    const body = schema.parse(await request.json());

    const device = await prisma.device.findUnique({
      where: { tokenHash: hashToken(body.deviceToken) },
      include: { member: true, visitor: true },
    });
    if (!device || device.revokedAt) {
      throw new ApiError(401, "This device is not paired. Please register or ask an usher for a pairing link.", {
        code: "DEVICE_NOT_BOUND",
      });
    }

    const program = await resolveCheckInProgram(body.programId);
    if (!program) {
      throw new ApiError(400, "There is no active check-in program right now.", { code: "NO_ACTIVE_PROGRAM" });
    }

    const now = new Date();

    if (device.memberId && device.member) {
      const member = device.member;
      if (member.status !== "active") {
        throw new ApiError(403, "This member record is not active. Please see an usher.", { code: "MEMBER_INACTIVE" });
      }

      const assignment = await prisma.workerAssignment.findFirst({
        where: { memberId: member.id, programId: program.id },
        select: { id: true },
      });

      let status: "present" | "early" | "on_time" | "late" = "present";
      if (member.isWorker && assignment) {
        const cutoff = program.programType.workerQrCutoffMinutes;
        if (isWorkerQrBlocked(now, program.startTime, cutoff)) {
          throw new ApiError(
            403,
            `Worker QR check-in closed ${cutoff} minutes after the program started. Please see an usher to be marked manually (late).`,
            { code: "WORKER_QR_CUTOFF" },
          );
        }
        const timing = classifyWorkerCheckIn(now, program.startTime, {
          graceMinutes: program.programType.workerGraceMinutes,
          cutoffMinutes: cutoff,
        });
        if (timing === "blocked") {
          throw new ApiError(403, "Worker QR check-in is closed. Please see an usher.", { code: "WORKER_QR_CUTOFF" });
        }
        status = timing;
      }

      const existing = await prisma.attendance.findUnique({
        where: { memberId_programId: { memberId: member.id, programId: program.id } },
      });

      if (existing?.isExcused) {
        throw new ApiError(409, "Your absence is marked excused for this program. Please speak to an usher if you are present.", {
          code: "EXCUSED",
        });
      }

      if (existing && existing.status !== "absent") {
        await prisma.device.update({ where: { id: device.id }, data: { lastSeenAt: now } });
        return NextResponse.json({
          ok: true,
          kind: "member",
          name: displayName(member),
          status: existing.status,
          checkInTime: existing.checkInTime?.toISOString() ?? null,
          alreadyCheckedIn: true,
          isWorker: member.isWorker && Boolean(assignment),
          program: { id: program.id, name: program.name, startTime: program.startTime.toISOString() },
        });
      }

      const attendance = await prisma.$transaction(async (tx) => {
        const record = await tx.attendance.upsert({
          where: { memberId_programId: { memberId: member.id, programId: program.id } },
          create: {
            memberId: member.id,
            programId: program.id,
            checkInTime: now,
            method: "qr_self",
            status,
          },
          update: {
            checkInTime: now,
            method: "qr_self",
            status,
            isExcused: false,
            excuseReason: null,
            markedBy: null,
          },
        });
        await tx.device.update({ where: { id: device.id }, data: { lastSeenAt: now } });
        return record;
      });

      return NextResponse.json({
        ok: true,
        kind: "member",
        name: displayName(member),
        status: attendance.status,
        checkInTime: attendance.checkInTime?.toISOString() ?? null,
        alreadyCheckedIn: false,
        isWorker: member.isWorker && Boolean(assignment),
        program: { id: program.id, name: program.name, startTime: program.startTime.toISOString() },
      });
    }

    if (device.visitorId && device.visitor) {
      const visitor = device.visitor;
      if (visitor.status === "converted") {
        throw new ApiError(409, "This visitor has been converted to a member. Please ask an usher to re-pair this device.", {
          code: "VISITOR_CONVERTED",
        });
      }
      if (visitor.status === "inactive") {
        throw new ApiError(403, "This visitor record is inactive. Please see an usher.", { code: "VISITOR_INACTIVE" });
      }

      const result = await prisma.$transaction(async (tx) => {
        const existingVisit = await tx.visitorVisit.findUnique({
          where: { visitorId_programId: { visitorId: visitor.id, programId: program.id } },
        });

        if (existingVisit) {
          const fresh = await tx.visitor.findUniqueOrThrow({ where: { id: visitor.id }, select: { visitCount: true } });
          await tx.device.update({ where: { id: device.id }, data: { lastSeenAt: now } });
          return { visitCount: fresh.visitCount, alreadyCheckedIn: true };
        }

        await tx.visitorVisit.create({
          data: { visitorId: visitor.id, programId: program.id, visitDate: program.date },
        });
        const updated = await tx.visitor.update({
          where: { id: visitor.id },
          data: {
            visitCount: { increment: 1 },
            status: visitor.status === "converted" ? "converted" : "returning",
            campusId: visitor.campusId ?? program.campusId,
          },
          select: { visitCount: true },
        });
        await tx.device.update({ where: { id: device.id }, data: { lastSeenAt: now } });
        return { visitCount: updated.visitCount, alreadyCheckedIn: false };
      });

      return NextResponse.json({
        ok: true,
        kind: "visitor",
        name: displayName(visitor),
        status: "returning",
        checkInTime: now.toISOString(),
        alreadyCheckedIn: result.alreadyCheckedIn,
        visitCount: result.visitCount,
        program: { id: program.id, name: program.name, startTime: program.startTime.toISOString() },
      });
    }

    throw new ApiError(401, "This device is not linked to a member or visitor.", { code: "DEVICE_NOT_BOUND" });
  } catch (error) {
    return jsonError(error);
  }
}
