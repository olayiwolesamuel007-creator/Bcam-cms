import { can, requirePageUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { MembersClient } from "@/components/features/members-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Members" };

export default async function MembersPage() {
  const user = await requirePageUser("members:read");
  const [campuses, departments] = await Promise.all([
    prisma.campus.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.department.findMany({
      select: { id: true, name: true, campusId: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <MembersClient
      campuses={campuses}
      departments={departments}
      canWrite={can(user.role, "members:write")}
      canImport={can(user.role, "members:import")}
      canManageDevices={can(user.role, "devices:write")}
      defaultCampusId={user.campusId}
      role={user.role}
    />
  );
}
