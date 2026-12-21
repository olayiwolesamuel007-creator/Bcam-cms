import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { bindDevice } from "@/lib/devices";
import { verifyPairingToken } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ token: z.string().min(10) });

/** Public endpoint: exchanges a valid short-lived pairing token for a device token. */
export async function POST(request: NextRequest) {
  try {
    const { token } = schema.parse(await request.json());
    const verified = verifyPairingToken(token);
    if (!verified) throw new ApiError(401, "This pairing link is invalid or has expired");

    const member = await prisma.member.findUnique({
      where: { id: verified.memberId },
      select: { id: true, firstName: true, lastName: true, email: true, status: true, campusId: true },
    });
    if (!member) throw new ApiError(404, "Member not found");
    if (member.status !== "active") throw new ApiError(409, "Only active members can pair a device");

    const existingDevice = await prisma.device.findFirst({
      where: { memberId: member.id, revokedAt: null },
      select: { id: true },
    });
    if (existingDevice) {
      throw new ApiError(409, "This member already has a paired device. Revoke the existing device before pairing a new one.");
    }

    const bound = await bindDevice({ memberId: member.id }, { email: member.email });

    await writeAuditLog({
      action: "device.pair",
      entity: "Member",
      entityId: member.id,
      meta: { strategy: "pairing_link" },
    });

    return NextResponse.json({
      deviceToken: bound.deviceToken,
      name: `${member.firstName} ${member.lastName}`.trim(),
      message: "Device paired successfully. Keep this browser for check-in.",
    });
  } catch (error) {
    return jsonError(error);
  }
}
