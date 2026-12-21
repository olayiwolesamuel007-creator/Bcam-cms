import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { createPairingToken, getAppUrl } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({}).optional();
type RouteContext = { params: Promise<{ id: string }> };

/** Staff creates a short-lived link that binds the member's phone to their record. */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("devices:write");
    bodySchema.parse(await request.json().catch(() => ({})));
    const { id } = await context.params;
    const member = await prisma.member.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!member) throw new ApiError(404, "Member not found");
    if (member.status !== "active") throw new ApiError(409, "Only active members can pair a device");

    const token = createPairingToken(member.id, 15 * 60);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || request.nextUrl.origin || getAppUrl();
    const url = `${baseUrl}/checkin/pair?token=${encodeURIComponent(token)}`;

    await writeAuditLog({
      userId: user.id,
      action: "device.pairing_link.create",
      entity: "Member",
      entityId: member.id,
    });

    return NextResponse.json({ token, url, expiresInSeconds: 15 * 60 });
  } catch (error) {
    return jsonError(error);
  }
}
