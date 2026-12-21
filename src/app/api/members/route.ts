import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { memberWhereForUser, requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { jsonError, normalizeEmail, normalizePhone, parseDateOnly } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { addDays, todayDateOnly } from "@/lib/time";
import { memberCreateSchema } from "@/lib/validation/members";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const listQuerySchema = z.object({
  query: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive", "transferred", "deceased"]).optional(),
  campusId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("members:read");
    const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = listQuerySchema.parse(raw);

    const filters: Prisma.MemberWhereInput[] = [memberWhereForUser(user)];
    if (query.status) filters.push({ status: query.status });
    if (query.campusId) filters.push({ campusId: query.campusId });
    if (query.departmentId) filters.push({ departmentId: query.departmentId });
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

    const where: Prisma.MemberWhereInput = { AND: filters };
    const [items, total] = await Promise.all([
      prisma.member.findMany({
        where,
        include: {
          campus: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
          engagement: { select: { score: true, computedAt: true } },
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.member.count({ where }),
    ]);

    return NextResponse.json({ items, total, page: query.page, pageSize: query.pageSize });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("members:write");
    const body = memberCreateSchema.parse(await request.json());
    const settings = await getSettings();
    const joinDate = parseDateOnly(body.joinDate ?? null, "joinDate") ?? todayDateOnly();
    const dob = parseDateOnly(body.dob ?? null, "dob");

    const member = await prisma.member.create({
      data: {
        firstName: body.firstName,
        lastName: body.lastName,
        phone: normalizePhone(body.phone),
        email: body.email ? normalizeEmail(body.email) : null,
        dob,
        gender: body.gender ?? null,
        householdId: body.householdId ?? null,
        departmentId: body.departmentId ?? null,
        campusId: body.campusId ?? user.campusId ?? null,
        joinDate,
        onboardingGraceUntil: addDays(joinDate, settings.onboarding_grace_days),
        status: body.status ?? "active",
        isWorker: body.isWorker ?? false,
        source: body.source ?? null,
        photoUrl: body.photoUrl ?? null,
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "member.create",
      entity: "Member",
      entityId: member.id,
      meta: { firstName: member.firstName, lastName: member.lastName },
    });

    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
