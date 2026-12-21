import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("followups:read");
    const params = request.nextUrl.searchParams;
    const status = params.get("status");
    const reason = params.get("reason");
    const assignedTo = params.get("assignedTo");
    const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
    const pageSize = 25;

    const filters: Prisma.FollowUpWhereInput[] = [];

    if (user.role === "dept_head") {
      filters.push({ member: { departmentId: user.departmentId ?? "__none__" } });
    } else if (user.campusId && user.role !== "admin" && user.role !== "pastor") {
      filters.push({
        OR: [
          { member: { campusId: user.campusId } },
          { visitor: { campusId: user.campusId } },
          { memberId: null, visitorId: null, sourceProgram: { campusId: user.campusId } },
        ],
      });
    }
    if (status && ["pending", "contacted", "resolved", "escalated", "closed"].includes(status)) {
      filters.push({ status: status as "pending" | "contacted" | "resolved" | "escalated" | "closed" });
    }
    if (reason && ["absence", "visitor_welcome", "newcomer_no_return", "worker_discipline", "manual"].includes(reason)) {
      filters.push({ reason: reason as "absence" | "visitor_welcome" | "newcomer_no_return" | "worker_discipline" | "manual" });
    }
    if (assignedTo) filters.push({ assignedTo });

    const where: Prisma.FollowUpWhereInput = filters.length > 0 ? { AND: filters } : {};
    const [items, total, assignees] = await Promise.all([
      prisma.followUp.findMany({
        where,
        include: {
          member: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
              campus: { select: { id: true, name: true } },
              department: { select: { id: true, name: true } },
            },
          },
          visitor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
              status: true,
              visitCount: true,
              campus: { select: { id: true, name: true } },
            },
          },
          sourceProgram: { select: { id: true, name: true, date: true, startTime: true } },
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.followUp.count({ where }),
      prisma.user.findMany({
        where: { active: true, role: { in: ["admin", "pastor", "followup_team", "dept_head"] } },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({ items, total, page, pageSize, assignees });
  } catch (error) {
    return jsonError(error);
  }
}
