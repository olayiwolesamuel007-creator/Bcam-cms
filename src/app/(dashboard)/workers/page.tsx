import { can, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { WorkersClient } from "@/components/features/workers-client";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workers" };

export default async function WorkersPage() {
  const user = await requirePageUser("workers:read");
  const [programs, workers, settings] = await Promise.all([
    prisma.program.findMany({
      where: user.campusId && user.role !== "admin" && user.role !== "pastor"
        ? { OR: [{ campusId: user.campusId }, { campusId: null }] }
        : undefined,
      select: { id: true, name: true, startTime: true, campus: { select: { name: true } } },
      orderBy: { startTime: "desc" },
      take: 30,
    }),
    prisma.member.findMany({
      where: {
        status: "active",
        isWorker: true,
        ...(user.role === "dept_head" ? { departmentId: user.departmentId ?? "__none__" } : {}),
        ...(user.campusId && user.role !== "admin" && user.role !== "pastor" ? { campusId: user.campusId } : {}),
      },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
    getSettings(),
  ]);

  return (
    <WorkersClient
      programs={programs.map((program) => ({
        id: program.id,
        name: program.name,
        label: `${program.name} · ${formatDateTime(program.startTime)}${program.campus ? ` · ${program.campus.name}` : ""}`,
      }))}
      workers={workers.map((worker) => ({ id: worker.id, name: `${worker.firstName} ${worker.lastName}` }))}
      canWrite={can(user.role, "workers:write")}
      canDiscipline={can(user.role, "workers:discipline")}
      fines={settings.worker_fines}
    />
  );
}
