import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, emptyToNull, jsonError, normalizeEmail, normalizePhone } from "@/lib/errors";
import { notifyRoles } from "@/lib/notifications";
import { visitorCreateSchema } from "@/lib/validation/visitors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("visitors:write");
    const body = visitorCreateSchema.parse(await request.json());
    const phone = normalizePhone(emptyToNull(body.phone));
    const emailRaw = emptyToNull(body.email);
    const email = emailRaw ? normalizeEmail(emailRaw) : null;
    const contactFilters = [...(phone ? [{ phone }] : []), ...(email ? [{ email }] : [])];

    const existingMember = await prisma.member.findFirst({ where: { OR: contactFilters }, select: { id: true } });
    if (existingMember) {
      throw new ApiError(409, "A member with this phone or email already exists. Use member records instead.");
    }
    const existingVisitor = await prisma.visitor.findFirst({ where: { OR: contactFilters }, select: { id: true } });
    if (existingVisitor) {
      throw new ApiError(409, "A visitor with this phone or email already exists. Log a return visit on their existing record instead.");
    }

    let program = null;
    if (body.firstVisitProgramId) {
      program = await prisma.program.findUnique({ where: { id: body.firstVisitProgramId } });
      if (!program) throw new ApiError(400, "First visit program not found");
    }
    if (body.invitedById) {
      const inviter = await prisma.member.findUnique({ where: { id: body.invitedById }, select: { id: true } });
      if (!inviter) throw new ApiError(400, "Inviting member not found");
    }

    const result = await prisma.$transaction(async (tx) => {
      const visitor = await tx.visitor.create({
        data: {
          firstName: body.firstName,
          lastName: emptyToNull(body.lastName),
          phone,
          email,
          address: emptyToNull(body.address),
          campusId: body.campusId ?? program?.campusId ?? user.campusId ?? null,
          invitedById: body.invitedById ?? null,
          firstVisitProgramId: program?.id ?? null,
          visitCount: program ? 1 : 0,
          status: "new",
        },
      });

      if (program) {
        await tx.visitorVisit.create({
          data: { visitorId: visitor.id, programId: program.id, visitDate: program.date },
        });
      }

      const followUp = await tx.followUp.create({
        data: {
          visitorId: visitor.id,
          reason: "visitor_welcome",
          sourceProgramId: program?.id ?? null,
          dedupeKey: `visitor_welcome:${visitor.id}`,
        },
      });

      return { visitor, followUp };
    });

    await notifyRoles(["followup_team", "admin"], {
      title: "New visitor registered",
      body: `${result.visitor.firstName} ${result.visitor.lastName ?? ""}`.trim() + " was registered for follow-up.",
      idempotencyKey: `visitor_welcome:${result.visitor.id}`,
      campusId: result.visitor.campusId,
    });

    await writeAuditLog({
      userId: user.id,
      action: "visitor.create",
      entity: "Visitor",
      entityId: result.visitor.id,
      meta: { firstVisitProgramId: program?.id ?? null },
    });

    return NextResponse.json({ visitor: result.visitor, followUpId: result.followUp.id }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
