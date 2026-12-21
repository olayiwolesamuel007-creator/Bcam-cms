import { can, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { AttendanceClient } from "@/components/features/attendance-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Attendance" };

export default async function AttendancePage() {
  const user = await requirePageUser("attendance:read");
  const programScope =
    user.role === "dept_head"
      ? undefined
      : user.campusId && user.role !== "admin" && user.role !== "pastor"
        ? { OR: [{ campusId: user.campusId }, { campusId: null }] }
        : undefined;

  const programs = await prisma.program.findMany({
    where: programScope,
    select: {
      id: true,
      name: true,
      date: true,
      startTime: true,
      status: true,
      programType: { select: { name: true } },
      campus: { select: { name: true } },
    },
    orderBy: [{ startTime: "desc" }],
    take: 60,
  });

  return (
    <AttendanceClient
      programs={programs.map((program) => ({
        id: program.id,
        name: program.name,
        date: program.date.toISOString(),
        startTime: program.startTime.toISOString(),
        status: program.status,
        programTypeName: program.programType.name,
        campusName: program.campus?.name ?? null,
      }))}
      canManual={can(user.role, "attendance:manual")}
      canExcuse={can(user.role, "attendance:excuse")}
    />
  );
}
