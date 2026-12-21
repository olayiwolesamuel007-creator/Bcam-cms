import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { disciplineUpdateSchema } from "@/lib/validation/workers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("workers:discipline");
    const { id } = await context.params;
    const body = disciplineUpdateSchema.parse(await request.json());
    if (Object.keys(body).length === 0) throw new ApiError(400, "No changes provided");

    const existing = await prisma.workerDiscipline.findUnique({
      where: { id },
      include: { member: { select: { campusId: true, departmentId: true } } },
    });
    if (!existing) throw new ApiError(404, "Discipline record not found");
    if (user.role === "dept_head" && existing.member.departmentId !== user.departmentId) {
      throw new ApiError(403, "Discipline record is outside your department scope");
    }
    if (user.campusId && existing.member.campusId && existing.member.campusId !== user.campusId && user.role !== "admin" && user.role !== "pastor") {
      throw new ApiError(403, "Discipline record is outside your campus scope");
    }

    const updated = await prisma.workerDiscipline.update({
      where: { id },
      data: {
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.action !== undefined ? { action: body.action } : {}),
        ...(body.reason !== undefined ? { reason: body.reason } : {}),
        ...(body.amount !== undefined ? { amount: body.amount } : {}),
      },
      include: {
        member: { select: { id: true, firstName: true, lastName: true, campusId: true } },
        program: { select: { id: true, name: true, date: true } },
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "worker.discipline.update",
      entity: "WorkerDiscipline",
      entityId: id,
      meta: { fields: Object.keys(body) },
    });

    return NextResponse.json(updated);
  } catch (error) {
    return jsonError(error);
  }
}
