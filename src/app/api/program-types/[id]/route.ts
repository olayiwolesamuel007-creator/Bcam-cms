import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { programTypeUpdateSchema } from "@/lib/validation/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("programs:write");
    const { id } = await context.params;
    const body = programTypeUpdateSchema.parse(await request.json());
    const existing = await prisma.programType.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Program type not found");

    const grace = body.workerGraceMinutes ?? existing.workerGraceMinutes;
    const cutoff = body.workerQrCutoffMinutes ?? existing.workerQrCutoffMinutes;
    if (cutoff < grace) throw new ApiError(400, "QR cutoff must be at least the grace period");

    const item = await prisma.programType.update({ where: { id }, data: body });
    await writeAuditLog({
      userId: user.id,
      action: "program_type.update",
      entity: "ProgramType",
      entityId: id,
      meta: { fields: Object.keys(body) },
    });
    return NextResponse.json(item);
  } catch (error) {
    return jsonError(error);
  }
}
