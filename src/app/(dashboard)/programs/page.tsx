import { can, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ProgramsClient } from "@/components/features/programs-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Programs" };

export default async function ProgramsPage() {
  const user = await requirePageUser("programs:read");
  const [programTypes, campuses] = await Promise.all([
    prisma.programType.findMany({ orderBy: [{ isSpecial: "asc" }, { name: "asc" }] }),
    prisma.campus.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <ProgramsClient
      initialProgramTypes={programTypes}
      campuses={campuses}
      canWrite={can(user.role, "programs:write")}
      defaultCampusId={user.campusId}
    />
  );
}
