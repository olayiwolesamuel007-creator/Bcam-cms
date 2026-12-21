import { can, requirePageUser, type Permission } from "@/lib/authz";
import { Sidebar, type NavItem } from "@/components/dashboard/sidebar";

export const dynamic = "force-dynamic";

const NAV: Array<{ href: string; label: string; icon: NavItem["icon"]; permission?: Permission }> = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/members", label: "Members", icon: "members", permission: "members:read" },
  { href: "/programs", label: "Programs", icon: "programs", permission: "programs:read" },
  { href: "/attendance", label: "Attendance", icon: "attendance", permission: "attendance:read" },
  { href: "/followups", label: "Follow-ups", icon: "followups", permission: "followups:read" },
  { href: "/visitors", label: "Visitors", icon: "visitors", permission: "visitors:read" },
  { href: "/workers", label: "Workers", icon: "workers", permission: "workers:read" },
  { href: "/reports", label: "Reports", icon: "reports", permission: "reports:read" },
  { href: "/settings", label: "Settings", icon: "settings", permission: "settings:read" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const items = NAV.filter((item) => !item.permission || can(user.role, item.permission)).map(
    ({ href, label, icon }) => ({ href, label, icon }),
  );

  return (
    <div className="min-h-dvh bg-slate-50 lg:flex">
      <Sidebar
        user={{ name: user.name, email: user.email, role: user.role }}
        items={items}
      />
      <main className="min-w-0 flex-1 pb-[calc(4.25rem+env(safe-area-inset-bottom))] lg:pb-0">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
