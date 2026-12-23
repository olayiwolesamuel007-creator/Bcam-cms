import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, emptyToNull, jsonError, normalizePhone } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z
  .object({
    active: z.boolean().optional(),
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().max(100).nullable().optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    role: z.string().trim().max(80).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "Provide at least one field to update" });

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("workers:write");
    const { id } = await context.params;
    const body = updateSchema.parse(await request.json());

    const existing = await prisma.servingWorker.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Serving team member not found");
    if (
      user.campusId &&
      user.role !== "admin" &&
      user.role !== "pastor" &&
      existing.campusId &&
      existing.campusId !== user.campusId
    ) {
      throw new ApiError(403, "Serving team member is outside your campus scope");
    }

    const phone = body.phone === undefined ? undefined : normalizePhone(emptyToNull(body.phone));
    if (phone) {
      const duplicate = await prisma.servingWorker.findFirst({
        where: { phone, id: { not: existing.id } },
        select: { id: true },
      });
      if (duplicate) throw new ApiError(409, "A serving team member with this phone already exists.");
    }

    const worker = await prisma.servingWorker.update({
      where: { id },
      data: {
        ...(body.active !== undefined ? { active: body.active } : {}),
        ...(body.firstName !== undefined ? { firstName: body.firstName } : {}),
        ...(body.lastName !== undefined ? { lastName: emptyToNull(body.lastName) } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(body.role !== undefined ? { role: emptyToNull(body.role) } : {}),
      },
      include: {
        campus: { select: { id: true, name: true } },
        _count: { select: { attendance: true } },
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "serving_worker.update",
      entity: "ServingWorker",
      entityId: worker.id,
      meta: { active: worker.active, fields: Object.keys(body) },
    });

    return NextResponse.json(worker);
  } catch (error) {
    return jsonError(error);
  }
}
