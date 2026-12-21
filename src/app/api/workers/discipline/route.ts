import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { memberWhereForUser, requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { notifyRoles } from "@/lib/notifications";
import { getSettings } from "@/lib/settings";
import { disciplineCreateSchema } from "@/lib/validation/workers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("workers:read");
    const params = request.nextUrl.searchParams;
    const programId = params.get("programId");
    const memberId = params.get("memberId");

    const filters: Prisma.WorkerDisciplineWhereInput[] = [];
    if (user.role === "dept_head") {
      filters.push({ member: { departmentId: user.departmentId ?? "__none__" } });
    } else if (user.campusId && user.role !== "admin" && user.role !== "pastor") {
      filters.push({ member: { campusId: user.campusId } });
    }
    if (programId) filters.push({ programId });
    if (memberId) filters.push({ memberId });

    const items = await prisma.workerDiscipline.findMany({
      where: filters.length ? { AND: filters } : {},
      include: {
        member: { select: { id: true, firstName: true, lastName: true, campusId: true } },
        program: { select: { id: true, name: true, date: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("workers:discipline");
    const body = disciplineCreateSchema.parse(await request.json());

    const member = await prisma.member.findFirst({
      where: { AND: [{ id: body.memberId }, memberWhereForUser(user)] },
      select: { id: true, firstName: true, lastName: true, campusId: true },
    });
    if (!member) throw new ApiError(404, "Member not found in your scope");

    const program = await prisma.program.findUnique({
      where: { id: body.programId },
      select: { id: true, name: true, campusId: true },
    });
    if (!program) throw new ApiError(404, "Program not found");
    if (user.campusId && program.campusId && program.campusId !== user.campusId && user.role !== "admin" && user.role !== "pastor") {
      throw new ApiError(403, "Program is outside your campus scope");
    }

    const assignment = await prisma.workerAssignment.findFirst({
      where: { memberId: member.id, programId: program.id },
      select: { id: true },
    });
    if (!assignment) throw new ApiError(400, "This member is not assigned as a worker for the selected program");

    const settings = await getSettings();
    const amount =
      body.action === "fine"
        ? (body.amount ?? (body.violation === "late" ? settings.worker_fines.late : settings.worker_fines.absent))
        : (body.amount ?? 0);

    const dedupeKey = `worker_discipline:${member.id}:${program.id}:${body.violation}`;
    const duplicate = await prisma.workerDiscipline.findUnique({ where: { dedupeKey }, select: { id: true } });
    if (duplicate) {
      throw new ApiError(409, "A discipline record already exists for this worker, program and violation type");
    }

    const discipline = await prisma.workerDiscipline.create({
      data: {
        memberId: member.id,
        programId: program.id,
        violation: body.violation,
        action: body.action,
        reason: body.reason,
        amount,
        status: body.status ?? "pending",
        recordedBy: user.id,
        dedupeKey,
      },
      include: {
        member: { select: { id: true, firstName: true, lastName: true, campusId: true } },
        program: { select: { id: true, name: true, date: true } },
      },
    });

    await notifyRoles(["worker_coordinator", "admin"], {
      title: "Worker discipline recorded",
      body: `${member.firstName} ${member.lastName} — ${body.violation} at ${program.name}. Action: ${body.action}${
        body.action === "fine" ? ` (${settings.worker_fines.currency} ${amount.toLocaleString()})` : ""
      }. Reason: ${body.reason}`,
      idempotencyKey: `worker_discipline:${discipline.id}`,
      campusId: member.campusId,
    });

    await writeAuditLog({
      userId: user.id,
      action: "worker.discipline.create",
      entity: "WorkerDiscipline",
      entityId: discipline.id,
      meta: { memberId: member.id, programId: program.id, violation: body.violation, action: body.action, amount },
    });

    return NextResponse.json(discipline, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
