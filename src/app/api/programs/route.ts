import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { jsonError, parseDateOnly } from "@/lib/errors";
import { programCreateSchema } from "@/lib/validation/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("programs:read");
    const params = request.nextUrl.searchParams;
    const where: Prisma.ProgramWhereInput = {};

    const from = params.get("from");
    const to = params.get("to");
    const programTypeId = params.get("programTypeId");
    const campusId = params.get("campusId");
    const status = params.get("status");

    if (from || to) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (from) dateFilter.gte = parseDateOnly(from, "from") ?? undefined;
      if (to) dateFilter.lte = parseDateOnly(to, "to") ?? undefined;
      where.date = dateFilter;
    }
    if (programTypeId) where.programTypeId = programTypeId;
    if (campusId) where.campusId = campusId;
    else if (user.campusId && user.role !== "admin" && user.role !== "pastor") where.campusId = user.campusId;
    if (status && ["scheduled", "cancelled", "completed"].includes(status)) {
      where.status = status as "scheduled" | "cancelled" | "completed";
    }

    const items = await prisma.program.findMany({
      where,
      include: {
        programType: true,
        campus: { select: { id: true, name: true } },
        _count: { select: { attendance: true, assignments: true, visits: true } },
      },
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
      take: 200,
    });

    return NextResponse.json({ items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("programs:write");
    const body = programCreateSchema.parse(await request.json());
    const date = parseDateOnly(body.date, "date");
    if (!date) throw new Error("unreachable");

    const program = await prisma.program.create({
      data: {
        programTypeId: body.programTypeId,
        campusId: body.campusId ?? user.campusId ?? null,
        name: body.name,
        date,
        startTime: new Date(body.startTime),
        endTime: body.endTime ? new Date(body.endTime) : null,
        qrActive: body.qrActive,
        status: body.status,
      },
      include: { programType: true, campus: true },
    });

    await writeAuditLog({
      userId: user.id,
      action: "program.create",
      entity: "Program",
      entityId: program.id,
      meta: { name: program.name, date: body.date },
    });

    return NextResponse.json(program, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
