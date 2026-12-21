import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/authz";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "member") redirect("/checkin");
  redirect("/dashboard");
}
