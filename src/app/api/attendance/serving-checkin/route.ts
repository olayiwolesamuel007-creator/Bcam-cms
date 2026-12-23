import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { ApiError, emptyToNull, jsonError, normalizePhone } from "@/lib/errors";
import { resolveCheckInProgram } from "@/lib/programs";
import { classifyWorkerCheckIn, isWorkerQrBlocked } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  programId: z.string().uuid().optional(),
});

const checkInSchema = z
  .object({
    programId: z.string().uuid().optional().nullable(),
    workerId: z.string().uuid().optional(),
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().max(100).optional().nullable(),
    phone: z.string().trim().max(32).optional().nullable(),
    role: z.string().trim().max(80).optional().nullable(),
  })
  .refine((data) => Boolean(data.workerId) || Boolean(data.firstName && emptyToNull(data.phone)), {
    message: "Choose your name from the serving team or enter your first name and phone number",
    path: ["firstName"],
  });

/** Lists the active serving-team roster for the program's QR check-in page. */
export async function GET(request: NextRequest) {
  try {
    const programIdParam = request.nextUrl.searchParams.get("programId") || undefined;
    const query = querySchema.parse({ programId: programIdParam });
    const program = await resolveCheckInProgram(query.programId ?? null);
    if (!program) {
      throw new ApiError(400, "There is no active check-in program right now.", { code: "NO_ACTIVE_PROGRAM" });
    }

    const workers = await prisma.servingWorker.findMany({
      where: {
        active: true,
        ...(program.campusId ? { OR: [{ campusId: program.campusId }, { campusId: null }] } : {}),
      },
      select: { id: true, firstName: true, lastName: true, role: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      take: 300,
    });

    return NextResponse.json(
      {
        program: {
          id: program.id,
          name: program.name,
          startTime: program.startTime.toISOString(),
        },
        workers: workers.map((worker) => ({
          id: worker.id,
          name: [worker.firstName, worker.lastName].filter(Boolean).join(" "),
          role: worker.role,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Checks in a serving-team member (roster selection, or name + phone on first use).
 * Creates only a ServingWorker + ServingAttendance record — never a Member or Visitor.
 * Worker timing rules (grace/cutoff) from the program type apply.
 */
export async function POST(request: NextRequest) {
  try {
    const body = checkInSchema.parse(await request.json());
    const program = await resolveCheckInProgram(body.programId ?? null);
    if (!program) {
      throw new ApiError(400, "There is no active check-in program right now.", { code: "NO_ACTIVE_PROGRAM" });
    }

    const now = new Date();
    const cutoffMinutes = program.programType.workerQrCutoffMinutes;
    const rules = {
      graceMinutes: program.programType.workerGraceMinutes,
      cutoffMinutes,
    };

    if (isWorkerQrBlocked(now, program.startTime, cutoffMinutes)) {
      throw new ApiError(
        403,
        `Worker QR check-in closed ${cutoffMinutes} minutes after the program started. Please see a coordinator.`,
        { code: "WORKER_QR_CUTOFF" },
      );
    }

    const timing = classifyWorkerCheckIn(now, program.startTime, rules);
    if (timing === "blocked") {
      throw new ApiError(403, "Worker QR check-in is closed. Please see a coordinator.", {
        code: "WORKER_QR_CUTOFF",
      });
    }

    const phone = normalizePhone(emptyToNull(body.phone));

    const result = await prisma.$transaction(async (tx) => {
      let worker;
      if (body.workerId) {
        worker = await tx.servingWorker.findUnique({ where: { id: body.workerId } });
        if (!worker) {
          throw new ApiError(404, "Serving team member not found. Try entering your name and phone instead.");
        }
        if (!worker.active) {
          throw new ApiError(403, "This serving team record is inactive. Please see a coordinator.");
        }
        if (worker.campusId && program.campusId && worker.campusId !== program.campusId) {
          throw new ApiError(403, "This serving team member belongs to another campus.");
        }
      } else {
        if (!phone) throw new ApiError(400, "Enter a valid phone number.");
        const firstName = body.firstName!.trim();
        const lastName = emptyToNull(body.lastName);
        const role = emptyToNull(body.role);
        const existing = await tx.servingWorker.findUnique({ where: { phone } });
        if (existing) {
          if (!existing.active) {
            throw new ApiError(403, "This serving team record is inactive. Please see a coordinator.");
          }
          worker = await tx.servingWorker.update({
            where: { id: existing.id },
            data: {
              lastName: existing.lastName ?? lastName,
              role: existing.role ?? role,
              campusId: existing.campusId ?? program.campusId,
            },
          });
        } else {
          worker = await tx.servingWorker.create({
            data: {
              firstName,
              lastName,
              phone,
              role,
              campusId: program.campusId,
            },
          });
        }
      }

      const existingAttendance = await tx.servingAttendance.findUnique({
        where: { workerId_programId: { workerId: worker.id, programId: program.id } },
      });
      if (existingAttendance) {
        return { worker, attendance: existingAttendance, alreadyCheckedIn: true };
      }

      const attendance = await tx.servingAttendance.create({
        data: {
          workerId: worker.id,
          programId: program.id,
          checkInTime: now,
          method: "qr_self",
          status: timing,
        },
      });
      return { worker, attendance, alreadyCheckedIn: false };
    });

    const name = [result.worker.firstName, result.worker.lastName].filter(Boolean).join(" ");
    await writeAuditLog({
      action: "serving_worker.qr_checkin",
      entity: "ServingAttendance",
      entityId: result.attendance.id,
      meta: {
        workerId: result.worker.id,
        programId: program.id,
        status: result.attendance.status,
        alreadyCheckedIn: result.alreadyCheckedIn,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        kind: "serving_worker",
        worker: { id: result.worker.id, name },
        status: result.attendance.status,
        checkInTime: result.attendance.checkInTime?.toISOString() ?? now.toISOString(),
        alreadyCheckedIn: result.alreadyCheckedIn,
        program: { id: program.id, name: program.name, startTime: program.startTime.toISOString() },
      },
      { status: result.alreadyCheckedIn ? 200 : 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
