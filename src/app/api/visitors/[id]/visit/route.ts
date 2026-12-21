import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { visitorVisitSchema } from "@/lib/validation/visitors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("visitors:write");
    const { id } = await context.params;
    const { programId } = visitorVisitSchema.parse(await request.json());

    const visitor = await prisma.visitor.findUnique({ where: { id } });
    if (!visitor) throw new ApiError(404, "Visitor not found");
    if (visitor.status === "converted" || visitor.convertedToMemberId) {
      throw new ApiError(409, "This visitor has already been converted to a member");
    }
    if (visitor.status === "inactive") throw new ApiError(409, "This visitor record is inactive");

    const program = await prisma.program.findUnique({ where: { id: programId } });
    if (!program) throw new ApiError(404, "Program not found");

    const existing = await prisma.visitorVisit.findUnique({
      where: { visitorId_programId: { visitorId: id, programId } },
    });
    if (existing) {
      return NextResponse.json({ alreadyLogged: true, visitCount: visitor.visitCount, visit: existing });
    }

    const result = await prisma.$transaction(async (tx) => {
      const visit = await tx.visitorVisit.create({
        data: { visitorId: id, programId, visitDate: program.date },
      });
      const updated = await tx.visitor.update({
        where: { id },
        data: {
          visitCount: { increment: 1 },
          status: "returning",
          campusId: visitor.campusId ?? program.campusId,
          firstVisitProgramId: visitor.firstVisitProgramId ?? program.id,
        },
        select: { visitCount: true, status: true },
      });
      return { visit, updated };
    });

    await writeAuditLog({
      userId: user.id,
      action: "visitor.visit.log",
      entity: "Visitor",
      entityId: id,
      meta: { programId, visitCount: result.updated.visitCount },
    });

    return NextResponse.json(
      { alreadyLogged: false, visitCount: result.updated.visitCount, visit: result.visit },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
