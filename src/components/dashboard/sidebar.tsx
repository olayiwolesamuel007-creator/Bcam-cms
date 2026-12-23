"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Church,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Settings,
  UserRound,
  Users,
  UserSearch,
  X,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
}

const ICONS = {
  dashboard: LayoutDashboard,
  members: Users,
  programs: CalendarDays,
  attendance: CheckCircle2,
  followups: ClipboardList,
  visitors: UserSearch,
  workers: UserRound,
  reports: BarChart3,
  settings: Settings,
} satisfies Record<string, LucideIcon>;

/**
 * Sidebar grouping. Items arrive pre-filtered by permission, so a section only
 * renders when at least one of its destinations is available to the user.
 */
const NAV_SECTIONS: Array<{ label: string; hrefs: string[] }> = [
  { label: "Overview", hrefs: ["/dashboard"] },
  { label: "Congregation", hrefs: ["/members", "/visitors", "/followups", "/workers"] },
  { label: "Operations", hrefs: ["/programs", "/attendance", "/reports"] },
  { label: "System", hrefs: ["/settings"] },
];

/**
 * Preferred order for the four primary tabs in the mobile bottom bar.
 * Any remaining destinations are available under "More".
 */
const MOBILE_PRIMARY_PRIORITY = [
  "/dashboard",
  "/attendance",
  "/members",
  "/followups",
  "/programs",
  "/visitors",
  "/workers",
  "/reports",
  "/settings",
];

const MAX_PRIMARY_TABS = 4;

function priorityRank(href: string) {
  const index = MOBILE_PRIMARY_PRIORITY.indexOf(href);
  return index === -1 ? MOBILE_PRIMARY_PRIORITY.length : index;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

export function Sidebar({
  user,
  items,
}: {
  user: { name: string; email: string; role: string };
  items: NavItem[];
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const roleLabel = user.role.replace(/_/g, " ");

  const knownHrefs = new Set(NAV_SECTIONS.flatMap((section) => section.hrefs));
  const sections = NAV_SECTIONS.map((section) => ({
    label: section.label,
    items: section.hrefs
      .map((href) => items.find((item) => item.href === href))
      .filter((item): item is NavItem => Boolean(item)),
  })).filter((section) => section.items.length > 0);
  const extraItems = items.filter((item) => !knownHrefs.has(item.href));
  if (extraItems.length > 0) sections.push({ label: "More", items: extraItems });

  const orderedMobileItems = [...items].sort((a, b) => priorityRank(a.href) - priorityRank(b.href));
  const mobilePrimary = orderedMobileItems.slice(0, MAX_PRIMARY_TABS);
  const mobileOverflow = orderedMobileItems.slice(MAX_PRIMARY_TABS);

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const overflowActive = mobileOverflow.some((item) => isActive(item.href));

  function logout() {
    void signOut({ callbackUrl: "/login" });
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex items-center gap-3 px-5 pb-2 pt-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
            <Church className="h-4 w-4" />
          </span>
          <p className="truncate text-sm font-semibold tracking-tight text-ink">Grace Attendance</p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 pt-2" aria-label="Main navigation">
          {sections.map((section) => (
            <div key={section.label} className="pt-4 first:pt-1">
              <p className="px-3 pb-1.5 text-[11px] font-medium text-faint">{section.label}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition duration-150 ease-out",
                        active
                          ? "bg-accent-soft font-medium text-accent"
                          : "text-muted hover:bg-hover hover:text-ink",
                      )}
                    >
                      {active ? (
                        <span
                          className="absolute bottom-2 left-0 top-2 w-[2px] rounded-full bg-accent"
                          aria-hidden
                        />
                      ) : null}
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-[11px] font-medium uppercase text-muted">
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{user.name}</p>
              <p className="truncate text-xs capitalize text-muted">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="icon-btn hover:text-danger"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top app bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
              <Church className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight text-ink">Grace Attendance</span>
              <span className="block truncate text-xs leading-tight text-muted">
                {user.name} · <span className="capitalize">{roleLabel}</span>
              </span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-0.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={logout}
              className="icon-btn"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="mx-auto flex max-w-lg items-stretch px-2">
          {mobilePrimary.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] transition duration-150 ease-out",
                  active ? "font-medium text-accent" : "text-muted hover:text-ink",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-10 items-center justify-center rounded-lg transition duration-150 ease-out",
                    active ? "bg-accent-soft" : "",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
          {mobileOverflow.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] transition duration-150 ease-out",
                overflowActive ? "font-medium text-accent" : "text-muted hover:text-ink",
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-10 items-center justify-center rounded-lg transition duration-150 ease-out",
                  overflowActive ? "bg-accent-soft" : "",
                )}
              >
                <MoreHorizontal className="h-4 w-4" />
              </span>
              <span>More</span>
            </button>
          ) : null}
        </div>
      </nav>

      {/* "More" bottom sheet */}
      {moreOpen && mobileOverflow.length > 0 ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="More navigation">
          <button
            type="button"
            className="animate-overlay-in absolute inset-0 bg-scrim"
            onClick={() => setMoreOpen(false)}
            aria-label="Close menu"
          />
          <div className="animate-sheet-in absolute inset-x-0 bottom-0 rounded-t-card border-t border-line bg-surface pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-lift">
            <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-4">
              <div className="min-w-0">
                <p className="text-base font-semibold text-ink">More</p>
                <p className="truncate text-xs text-muted">
                  {user.name} · <span className="capitalize">{roleLabel}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 px-4 py-3">
              {mobileOverflow.map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 text-center text-xs transition duration-150 ease-out",
                      active
                        ? "border-accent-line bg-accent-soft font-medium text-accent"
                        : "border-line bg-surface text-muted hover:bg-hover hover:text-ink",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="leading-tight">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
