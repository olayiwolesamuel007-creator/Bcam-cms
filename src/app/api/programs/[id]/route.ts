import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError, parseDateOnly } from "@/lib/errors";
import { programUpdateSchema } from "@/lib/validation/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("programs:write");
    const { id } = await context.params;
    const body = programUpdateSchema.parse(await request.json());
    const existing = await prisma.program.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Program not found");

    const startTime = body.startTime ? new Date(body.startTime) : existing.startTime;
    const endTime = body.endTime === undefined ? existing.endTime : body.endTime ? new Date(body.endTime) : null;
    if (endTime && endTime <= startTime) throw new ApiError(400, "End time must be after start time");

    const program = await prisma.program.update({
      where: { id },
      data: {
        ...(body.programTypeId !== undefined ? { programTypeId: body.programTypeId } : {}),
        ...(body.campusId !== undefined ? { campusId: body.campusId } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.date !== undefined ? { date: parseDateOnly(body.date, "date")! } : {}),
        startTime,
        endTime,
        ...(body.qrActive !== undefined ? { qrActive: body.qrActive } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      },
      include: { programType: true, campus: true },
    });

    await writeAuditLog({
      userId: user.id,
      action: "program.update",
      entity: "Program",
      entityId: id,
      meta: { fields: Object.keys(body) },
    });

    return NextResponse.json(program);
  } catch (error) {
    return jsonError(error);
  }
}
