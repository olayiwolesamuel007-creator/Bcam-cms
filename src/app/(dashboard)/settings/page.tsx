import { can, requirePageUser } from "@/lib/authz";
import { getSettings } from "@/lib/settings";
import { SettingsClient } from "@/components/features/settings-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePageUser("settings:read");
  const settings = await getSettings();
  return <SettingsClient initialSettings={settings} canWrite={can(user.role, "settings:write")} />;
}
