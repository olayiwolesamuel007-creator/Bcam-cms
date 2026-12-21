import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { assertMemberInScope, memberWhereForUser, requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError, normalizeEmail, normalizePhone, parseDateOnly } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { addDays } from "@/lib/time";
import { memberUpdateSchema } from "@/lib/validation/members";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function findScopedMember(id: string, user: Awaited<ReturnType<typeof requireApiUser>>) {
  const member = await prisma.member.findFirst({
    where: { AND: [{ id }, memberWhereForUser(user)] },
  });
  if (!member) {
    // Do not reveal whether a member exists outside the caller's scope.
    throw new ApiError(404, "Member not found");
  }
  assertMemberInScope(user, member);
  return member;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("members:read");
    const { id } = await context.params;
    const member = await prisma.member.findFirst({
      where: { AND: [{ id }, memberWhereForUser(user)] },
      include: {
        campus: true,
        department: true,
        household: true,
        engagement: true,
        devices: {
          select: { id: true, email: true, boundAt: true, lastSeenAt: true, revokedAt: true },
          orderBy: { boundAt: "desc" },
        },
        _count: { select: { attendance: true, followUps: true, assignments: true } },
      },
    });
    if (!member) throw new ApiError(404, "Member not found");
    return NextResponse.json(member);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("members:write");
    const { id } = await context.params;
    await findScopedMember(id, user);
    const body = memberUpdateSchema.parse(await request.json());
    const settings = await getSettings();

    const data: Prisma.MemberUncheckedUpdateInput = {};
    if (body.firstName !== undefined) data.firstName = body.firstName;
    if (body.lastName !== undefined) data.lastName = body.lastName;
    if (body.phone !== undefined) data.phone = normalizePhone(body.phone);
    if (body.email !== undefined) data.email = body.email ? normalizeEmail(body.email) : null;
    if (body.dob !== undefined) data.dob = parseDateOnly(body.dob, "dob");
    if (body.gender !== undefined) data.gender = body.gender;
    if (body.householdId !== undefined) data.householdId = body.householdId;
    if (body.departmentId !== undefined) data.departmentId = body.departmentId;
    if (body.campusId !== undefined) data.campusId = body.campusId;
    if (body.status !== undefined) data.status = body.status;
    if (body.isWorker !== undefined) data.isWorker = body.isWorker;
    if (body.source !== undefined) data.source = body.source;
    if (body.photoUrl !== undefined) data.photoUrl = body.photoUrl;
    if (body.joinDate !== undefined) {
      const joinDate = parseDateOnly(body.joinDate, "joinDate");
      data.joinDate = joinDate;
      data.onboardingGraceUntil = joinDate ? addDays(joinDate, settings.onboarding_grace_days) : null;
    }

    const member = await prisma.member.update({ where: { id }, data });

    await writeAuditLog({
      userId: user.id,
      action: "member.update",
      entity: "Member",
      entityId: id,
      meta: { fields: Object.keys(data) },
    });

    return NextResponse.json(member);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("members:write");
    const { id } = await context.params;
    await findScopedMember(id, user);

    // Soft-deactivate: attendance history and follow-up audit trails are preserved.
    const member = await prisma.member.update({
      where: { id },
      data: { status: "inactive" },
    });

    await writeAuditLog({
      userId: user.id,
      action: "member.deactivate",
      entity: "Member",
      entityId: id,
    });

    return NextResponse.json({ id: member.id, status: member.status });
  } catch (error) {
    return jsonError(error);
  }
}
