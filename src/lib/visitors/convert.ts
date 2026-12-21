import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { addDays, todayDateOnly } from "@/lib/time";

export async function convertVisitorToMember(visitorId: string) {
  const settings = await getSettings();
  const visitor = await prisma.visitor.findUnique({ where: { id: visitorId } });
  if (!visitor) throw new ApiError(404, "Visitor not found");
  if (visitor.convertedToMemberId) {
    const existing = await prisma.member.findUnique({ where: { id: visitor.convertedToMemberId } });
    return { member: existing, alreadyConverted: true };
  }
  if (visitor.status === "inactive") throw new ApiError(409, "Inactive visitors cannot be converted");

  const member = await prisma.$transaction(async (tx) => {
    const contactFilters = [
      ...(visitor.phone ? [{ phone: visitor.phone }] : []),
      ...(visitor.email ? [{ email: visitor.email }] : []),
    ];
    let target = contactFilters.length
      ? await tx.member.findFirst({
          where: { OR: contactFilters },
          include: { visitorRecord: { select: { id: true } } },
        })
      : null;

    if (target?.visitorRecord && target.visitorRecord.id !== visitor.id) {
      throw new ApiError(409, "The matching member is already linked to a different visitor record");
    }

    if (!target) {
      const today = todayDateOnly();
      target = await tx.member.create({
        data: {
          firstName: visitor.firstName,
          lastName: visitor.lastName ?? "",
          phone: visitor.phone,
          email: visitor.email,
          campusId: visitor.campusId,
          joinDate: today,
          onboardingGraceUntil: addDays(today, settings.onboarding_grace_days),
          status: "active",
          source: "visitor_conversion",
        },
        include: { visitorRecord: { select: { id: true } } },
      });
    }

    await tx.visitor.update({
      where: { id: visitor.id },
      data: { status: "converted", convertedToMemberId: target.id },
    });

    // Carry the visitor's paired device over to their new member record.
    await tx.device.updateMany({
      where: { visitorId: visitor.id, revokedAt: null },
      data: { memberId: target.id, visitorId: null },
    });

    await tx.followUp.updateMany({
      where: {
        visitorId: visitor.id,
        reason: { in: ["visitor_welcome", "newcomer_no_return"] },
        status: { in: ["pending", "contacted", "escalated"] },
      },
      data: { status: "resolved", resolvedAt: new Date() },
    });

    return target;
  });

  return { member, alreadyConverted: false };
}
