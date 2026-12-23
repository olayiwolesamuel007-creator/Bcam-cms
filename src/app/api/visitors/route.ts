import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, emptyToNull, jsonError, normalizeEmail, normalizePhone } from "@/lib/errors";
import { notifyRoles } from "@/lib/notifications";
import { visitorCreateSchema } from "@/lib/validation/visitors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const listQuerySchema = z.object({
  query: z.string().trim().max(100).optional(),
  status: z.enum(["new", "following_up", "returning", "converted", "inactive"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("visitors:read");
    const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = listQuerySchema.parse(raw);

    const filters: Prisma.VisitorWhereInput[] = [];
    if (user.campusId && user.role !== "admin" && user.role !== "pastor") {
      filters.push({ campusId: user.campusId });
    }
    if (query.status) filters.push({ status: query.status });
    if (query.query) {
      const term = query.query;
      filters.push({
        OR: [
          { firstName: { contains: term, mode: "insensitive" } },
          { lastName: { contains: term, mode: "insensitive" } },
          { phone: { contains: term, mode: "insensitive" } },
          { email: { contains: term, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.VisitorWhereInput = filters.length > 0 ? { AND: filters } : {};
    const pageSize = 25;
    const [items, total] = await Promise.all([
      prisma.visitor.findMany({
        where,
        include: {
          campus: { select: { id: true, name: true } },
          firstVisitProgram: { select: { id: true, name: true, date: true } },
          convertedToMember: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { visits: true, followUps: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.visitor.count({ where }),
    ]);

    return NextResponse.json({ items, total, page: query.page, pageSize });
  } catch (error) {
    return jsonError(error);
  }
}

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
