import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { memberWhereForUser, requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { programAssignmentSchema } from "@/lib/validation/workers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({ programId: z.string().uuid() });

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("workers:read");
    const { programId } = querySchema.parse({ programId: request.nextUrl.searchParams.get("programId") });
    const program = await prisma.program.findUnique({ where: { id: programId }, select: { id: true, campusId: true } });
    if (!program) throw new ApiError(404, "Program not found");
    if (user.campusId && program.campusId && program.campusId !== user.campusId && user.role !== "admin" && user.role !== "pastor") {
      throw new ApiError(403, "Program is outside your campus scope");
    }

    const where: Prisma.WorkerAssignmentWhereInput = { programId };
    if (user.role === "dept_head") where.member = { departmentId: user.departmentId ?? "__none__" };

    const items = await prisma.workerAssignment.findMany({
      where,
      include: {
        member: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("workers:write");
    const body = programAssignmentSchema.parse(await request.json());
    const member = await prisma.member.findFirst({
      where: { AND: [{ id: body.memberId }, memberWhereForUser(user)] },
      select: { id: true, isWorker: true, firstName: true, lastName: true, campusId: true },
    });
    if (!member) throw new ApiError(404, "Member not found in your scope");
    if (!member.isWorker) throw new ApiError(400, "Mark this member as a worker before assigning them to a program");

    const program = await prisma.program.findUnique({ where: { id: body.programId }, select: { id: true, campusId: true, startTime: true } });
    if (!program) throw new ApiError(404, "Program not found");
    if (user.campusId && program.campusId && program.campusId !== user.campusId && user.role !== "admin" && user.role !== "pastor") {
      throw new ApiError(403, "Program is outside your campus scope");
    }

    const existing = await prisma.workerAssignment.findFirst({
      where: { memberId: member.id, programId: program.id, role: body.role },
      select: { id: true },
    });
    if (existing) throw new ApiError(409, "This worker already has that role for the program");

    const assignment = await prisma.workerAssignment.create({
      data: {
        memberId: member.id,
        programId: program.id,
        role: body.role,
        expectedArrival: body.expectedArrival ? new Date(body.expectedArrival) : program.startTime,
      },
      include: { member: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } } },
    });

    await writeAuditLog({
      userId: user.id,
      action: "worker.assignment.create",
      entity: "WorkerAssignment",
      entityId: assignment.id,
      meta: { memberId: member.id, programId: program.id, role: body.role },
    });

    return NextResponse.json(assignment, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
