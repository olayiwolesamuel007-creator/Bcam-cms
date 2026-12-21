import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { notifyRoles } from "@/lib/notifications";
import { convertVisitorToMember } from "@/lib/visitors/convert";
import { getSettings } from "@/lib/settings";

const DAY = 24 * 60 * 60 * 1000;

export async function runNewcomerNoReturn() {
  const settings = await getSettings();
  const cutoff = new Date(Date.now() - settings.newcomer_followup_no_return_days * DAY);

  const visitors = await prisma.visitor.findMany({
    where: {
      createdAt: { lte: cutoff },
      convertedToMemberId: null,
      status: { notIn: ["converted", "inactive"] },
      visitCount: { lte: 1 },
      followUps: { none: { reason: "newcomer_no_return" } },
    },
    select: { id: true, firstName: true, lastName: true, campusId: true, createdAt: true },
  });

  let created = 0;
  for (const visitor of visitors) {
    try {
      const followUp = await prisma.followUp.create({
        data: {
          visitorId: visitor.id,
          reason: "newcomer_no_return",
          dedupeKey: `newcomer_no_return:${visitor.id}`,
        },
      });
      created += 1;

      if (visitor.campusId) {
        // Keep visitor status accurate for filtering without overwriting returning/converted states.
      }
      await prisma.visitor.updateMany({
        where: { id: visitor.id, status: "new" },
        data: { status: "following_up" },
      });

      await notifyRoles(["followup_team", "admin"], {
        title: "Newcomer has not returned",
        body: `${visitor.firstName} ${visitor.lastName ?? ""}`.trim() + ` registered ${settings.newcomer_followup_no_return_days}+ days ago and has not returned. Please reach out.`,
        idempotencyKey: `newcomer_no_return:${followUp.id}`,
        campusId: visitor.campusId,
      });
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }

  await writeAuditLog({
    action: "job.newcomer_no_return",
    entity: "JobRun",
    meta: { candidates: visitors.length, created },
  });

  return { candidates: visitors.length, followUpsCreated: created };
}

export async function runVisitorConversion() {
  const settings = await getSettings();
  if (!settings.auto_convert_visitors) {
    return { enabled: false, candidates: 0, converted: 0, skipped: 0, errors: [] as string[] };
  }

  const cutoff = new Date(Date.now() - settings.conversion_after_days * DAY);
  const visitThreshold = Math.max(0, settings.conversion_after_visits);
  const visitors = await prisma.visitor.findMany({
    where: {
      createdAt: { lte: cutoff },
      convertedToMemberId: null,
      status: { notIn: ["converted", "inactive"] },
      ...(visitThreshold > 0 ? { visitCount: { gte: visitThreshold } } : {}),
    },
    select: { id: true },
  });

  let converted = 0;
  let skipped = 0;
  const errors: string[] = [];
  for (const visitor of visitors) {
    try {
      const result = await convertVisitorToMember(visitor.id);
      if (result.alreadyConverted || !result.member) {
        skipped += 1;
        continue;
      }
      converted += 1;
      await writeAuditLog({
        action: "visitor.auto_convert",
        entity: "Visitor",
        entityId: visitor.id,
        meta: { memberId: result.member.id },
      });
    } catch (error) {
      skipped += 1;
      errors.push(`${visitor.id}: ${error instanceof Error ? error.message : "conversion failed"}`);
    }
  }

  return { enabled: true, candidates: visitors.length, converted, skipped, errors };
}
