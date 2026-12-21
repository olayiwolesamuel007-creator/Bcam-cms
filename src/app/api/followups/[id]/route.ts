import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  status: z.enum(["pending", "contacted", "resolved", "escalated", "closed"]).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("followups:write");
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    if (Object.keys(body).length === 0) throw new ApiError(400, "No changes provided");

    const existing = await prisma.followUp.findUnique({
      where: { id },
      include: { member: { select: { departmentId: true, campusId: true } }, visitor: { select: { campusId: true } } },
    });
    if (!existing) throw new ApiError(404, "Follow-up not found");

    if (user.role === "dept_head") {
      if (!user.departmentId || existing.member?.departmentId !== user.departmentId) {
        throw new ApiError(403, "This follow-up is outside your department scope");
      }
    } else if (user.campusId && user.role !== "admin" && user.role !== "pastor") {
      const campusId = existing.member?.campusId ?? existing.visitor?.campusId ?? null;
      if (campusId && campusId !== user.campusId) {
        throw new ApiError(403, "This follow-up is outside your campus scope");
      }
    }

    if (body.assignedTo) {
      const assignee = await prisma.user.findFirst({
        where: { id: body.assignedTo, active: true },
        select: { id: true },
      });
      if (!assignee) throw new ApiError(400, "Assignee not found or inactive");
    }

    const resolvedStatuses: Array<typeof existing.status> = ["resolved", "closed"];
    const nextStatus = body.status ?? existing.status;
    const resolvedAt = resolvedStatuses.includes(nextStatus)
      ? existing.resolvedAt ?? new Date()
      : null;

    const followUp = await prisma.followUp.update({
      where: { id },
      data: {
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.assignedTo !== undefined ? { assignedTo: body.assignedTo } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        resolvedAt,
      },
      include: {
        member: { select: { id: true, firstName: true, lastName: true } },
        visitor: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "followup.update",
      entity: "FollowUp",
      entityId: id,
      meta: { fields: Object.keys(body), status: nextStatus },
    });

    return NextResponse.json(followUp);
  } catch (error) {
    return jsonError(error);
  }
}
