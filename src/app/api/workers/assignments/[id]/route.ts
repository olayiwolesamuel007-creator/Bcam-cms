import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("workers:write");
    const { id } = await context.params;
    const assignment = await prisma.workerAssignment.findUnique({
      where: { id },
      include: { program: { select: { campusId: true } }, member: { select: { campusId: true, departmentId: true } } },
    });
    if (!assignment) throw new ApiError(404, "Assignment not found");
    if (user.campusId && assignment.program.campusId && assignment.program.campusId !== user.campusId && user.role !== "admin" && user.role !== "pastor") {
      throw new ApiError(403, "Assignment is outside your campus scope");
    }

    await prisma.workerAssignment.delete({ where: { id } });
    await writeAuditLog({
      userId: user.id,
      action: "worker.assignment.delete",
      entity: "WorkerAssignment",
      entityId: id,
      meta: { memberId: assignment.memberId, programId: assignment.programId },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
