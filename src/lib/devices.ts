import { prisma } from "@/lib/db";
import { generateOpaqueToken, hashToken } from "@/lib/security";

export interface BoundDevice {
  strategy: "member" | "visitor" | "kiosk";
  deviceToken: string;
}

/**
 * Creates a device-bound token. The raw token is returned once to the caller
 * and only its SHA-256 hash is persisted. A member and visitor cannot both be set.
 */
export async function bindDevice(
  subject: { memberId: string } | { visitorId: string },
  options: { email?: string | null; db?: Pick<typeof prisma, "device"> } = {},
): Promise<BoundDevice> {
  const db = options.db ?? prisma;
  const deviceToken = generateOpaqueToken(32);
  await db.device.create({
    data: {
      tokenHash: hashToken(deviceToken),
      memberId: "memberId" in subject ? subject.memberId : null,
      visitorId: "visitorId" in subject ? subject.visitorId : null,
      email: options.email ?? null,
    },
  });
  return { strategy: "memberId" in subject ? "member" : "visitor", deviceToken };
}

export async function findDeviceByToken(deviceToken: string) {
  return prisma.device.findUnique({
    where: { tokenHash: hashToken(deviceToken) },
    include: {
      member: true,
      visitor: true,
    },
  });
}

export async function revokeDevice(deviceId: string) {
  return prisma.device.update({
    where: { id: deviceId },
    data: { revokedAt: new Date() },
  });
}
