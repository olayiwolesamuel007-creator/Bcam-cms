import type { NotificationChannel, Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";

interface QueueInput {
  userId?: string | null;
  channel?: NotificationChannel;
  title?: string;
  body: string;
  idempotencyKey?: string;
}

/**
 * Creates a notification record. In-app notifications are immediately visible;
 * WhatsApp/email rows stay queued until a sender worker processes them.
 */
export async function queueNotification(input: QueueInput, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const channel = input.channel ?? "in_app";
  try {
    return await db.notification.create({
      data: {
        userId: input.userId ?? null,
        channel,
        title: input.title ?? null,
        body: input.body,
        idempotencyKey: input.idempotencyKey ?? null,
        status: channel === "in_app" ? "sent" : "queued",
        sentAt: channel === "in_app" ? new Date() : null,
      },
    });
  } catch (error) {
    // Idempotent retries hit the unique idempotencyKey. Any other failure should be visible.
    if ((error as { code?: string }).code === "P2002") return null;
    throw error;
  }
}

/** Fan out an in-app notification to every active user holding one of the given roles. */
export async function notifyRoles(
  roles: UserRole[],
  input: { title: string; body: string; idempotencyKey: string; campusId?: string | null },
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const users = await db.user.findMany({
    where: {
      role: { in: roles },
      active: true,
      ...(input.campusId ? { OR: [{ campusId: input.campusId }, { campusId: null }] } : {}),
    },
    select: { id: true },
  });

  for (const user of users) {
    await queueNotification(
      {
        userId: user.id,
        channel: "in_app",
        title: input.title,
        body: input.body,
        idempotencyKey: `${input.idempotencyKey}:${user.id}`,
      },
      db,
    );
  }
  return users.length;
}
