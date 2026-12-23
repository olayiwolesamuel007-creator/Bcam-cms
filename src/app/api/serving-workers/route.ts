import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, emptyToNull, jsonError, normalizePhone } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().max(100).optional().nullable(),
  phone: z.string().trim().max(32).optional().nullable(),
  role: z.string().trim().max(80).optional().nullable(),
});

function rosterScope(user: { role: string; campusId: string | null }): Prisma.ServingWorkerWhereInput {
  if (user.campusId && user.role !== "admin" && user.role !== "pastor") {
    return { OR: [{ campusId: user.campusId }, { campusId: null }] };
  }
  return {};
}

export async function GET() {
  try {
    const user = await requireApiUser("workers:read");
    const items = await prisma.servingWorker.findMany({
      where: rosterScope(user),
      include: {
        campus: { select: { id: true, name: true } },
        _count: { select: { attendance: true } },
      },
      orderBy: [{ active: "desc" }, { firstName: "asc" }, { lastName: "asc" }],
      take: 500,
    });
    return NextResponse.json({ items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("workers:write");
    const body = createSchema.parse(await request.json());
    const phone = normalizePhone(emptyToNull(body.phone));

    if (phone) {
      const existing = await prisma.servingWorker.findUnique({ where: { phone }, select: { id: true } });
      if (existing) throw new ApiError(409, "A serving team member with this phone already exists.");
    }

    const worker = await prisma.servingWorker.create({
      data: {
        firstName: body.firstName,
        lastName: emptyToNull(body.lastName),
        phone,
        role: emptyToNull(body.role),
        campusId: user.campusId ?? null,
      },
      include: {
        campus: { select: { id: true, name: true } },
        _count: { select: { attendance: true } },
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "serving_worker.create",
      entity: "ServingWorker",
      entityId: worker.id,
      meta: { firstName: worker.firstName, lastName: worker.lastName, phone: worker.phone },
    });

    return NextResponse.json(worker, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
