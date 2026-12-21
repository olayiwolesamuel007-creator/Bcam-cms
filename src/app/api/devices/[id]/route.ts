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
    const user = await requireApiUser("devices:write");
    const { id } = await context.params;
    const device = await prisma.device.findUnique({ where: { id }, select: { id: true, memberId: true, visitorId: true } });
    if (!device) throw new ApiError(404, "Device not found");

    const revoked = await prisma.device.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    await writeAuditLog({
      userId: user.id,
      action: "device.revoke",
      entity: "Device",
      entityId: id,
      meta: { memberId: device.memberId, visitorId: device.visitorId },
    });

    return NextResponse.json({ id: revoked.id, revokedAt: revoked.revokedAt });
  } catch (error) {
    return jsonError(error);
  }
}
