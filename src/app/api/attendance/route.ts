import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("attendance:read");
    const programId = request.nextUrl.searchParams.get("programId");

    if (!programId) {
      const records = await prisma.attendance.findMany({
        where:
          user.role === "admin" || user.role === "pastor"
            ? {}
            : { member: { campusId: user.campusId ?? "__none__" } },
        include: {
          member: { select: { id: true, firstName: true, lastName: true } },
          program: { select: { id: true, name: true, date: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return NextResponse.json({ records });
    }

    const program = await prisma.program.findUnique({
      where: { id: programId },
      include: { programType: true, campus: true },
    });
    if (!program) throw new ApiError(404, "Program not found");

    const scopedCampus = user.role !== "admin" && user.role !== "pastor" ? user.campusId : null;
    if (scopedCampus && program.campusId && program.campusId !== scopedCampus) {
      throw new ApiError(403, "Program is outside your campus scope");
    }

    const memberFilters: Prisma.MemberWhereInput[] = [{ status: "active" }];
    if (program.campusId) memberFilters.push({ campusId: program.campusId });
    if (user.role === "dept_head") memberFilters.push({ departmentId: user.departmentId ?? "__none__" });
    if (scopedCampus) memberFilters.push({ campusId: scopedCampus });

    const members = await prisma.member.findMany({
      where: { AND: memberFilters },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        isWorker: true,
        campusId: true,
        departmentId: true,
        attendance: { where: { programId: program.id } },
        assignments: { where: { programId: program.id }, select: { role: true } },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });

    const roster = members.map((member) => ({
      id: member.id,
      firstName: member.firstName,
      lastName: member.lastName,
      isWorker: member.isWorker,
      workerRoles: member.assignments.map((assignment) => assignment.role),
      attendance: member.attendance[0] ?? null,
    }));

    const counts = {
      total: roster.length,
      checkedIn: roster.filter((row) => row.attendance && row.attendance.status !== "absent" && !row.attendance.isExcused).length,
      excused: roster.filter((row) => row.attendance?.isExcused).length,
      absent: roster.filter((row) => row.attendance?.status === "absent" && !row.attendance.isExcused).length,
      notRecorded: roster.filter((row) => !row.attendance).length,
    };

    const serving = await prisma.servingAttendance.findMany({
      where: { programId: program.id },
      select: {
        id: true,
        status: true,
        checkInTime: true,
        method: true,
        worker: { select: { id: true, firstName: true, lastName: true, role: true } },
      },
      orderBy: [{ checkInTime: "asc" }],
    });

    return NextResponse.json({
      program,
      roster,
      counts,
      serving,
    });
  } catch (error) {
    return jsonError(error);
  }
}
