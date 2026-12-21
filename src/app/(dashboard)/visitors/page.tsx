import { can, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { VisitorsClient } from "@/components/features/visitors-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitors" };

export default async function VisitorsPage() {
  const user = await requirePageUser("visitors:read");
  const [campuses, programs] = await Promise.all([
    prisma.campus.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.program.findMany({
      select: { id: true, name: true, startTime: true },
      orderBy: { startTime: "desc" },
      take: 50,
    }),
  ]);

  return (
    <VisitorsClient
      campuses={campuses}
      programs={programs.map((program) => ({ id: program.id, name: program.name, startTime: program.startTime.toISOString() }))}
      canWrite={can(user.role, "visitors:write")}
      canConvert={can(user.role, "visitors:convert")}
      defaultCampusId={user.campusId}
    />
  );
}
