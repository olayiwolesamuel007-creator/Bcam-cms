import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ active: z.boolean() });
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("programs:write");
    const { id } = await context.params;
    const { active } = schema.parse(await request.json());

    const existing = await prisma.program.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Program not found");
    if (existing.status === "cancelled" && active) {
      throw new ApiError(409, "Cannot activate QR for a cancelled program");
    }

    const program = await prisma.program.update({
      where: { id },
      data: { qrActive: active },
      select: { id: true, name: true, qrActive: true, status: true },
    });

    await writeAuditLog({
      userId: user.id,
      action: active ? "program.qr.activate" : "program.qr.deactivate",
      entity: "Program",
      entityId: id,
    });

    return NextResponse.json(program);
  } catch (error) {
    return jsonError(error);
  }
}
