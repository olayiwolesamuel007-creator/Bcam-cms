import { can, requirePageUser } from "@/lib/authz";
import { FollowupsClient } from "@/components/features/followups-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Follow-ups" };

export default async function FollowupsPage() {
  const user = await requirePageUser("followups:read");
  return <FollowupsClient canWrite={can(user.role, "followups:write")} currentUserId={user.id} />;
}
