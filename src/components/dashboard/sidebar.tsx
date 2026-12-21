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

  const orderedMobileItems = [...items].sort((a, b) => priorityRank(a.href) - priorityRank(b.href));
  const mobilePrimary = orderedMobileItems.slice(0, MAX_PRIMARY_TABS);
  const mobileOverflow = orderedMobileItems.slice(MAX_PRIMARY_TABS);
  const overflowActive = mobileOverflow.some((item) => isActive(item.href));

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function logout() {
    void signOut({ callbackUrl: "/login" });
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-700 text-white">
            <Church className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900">Grace Attendance</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Church OS</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main navigation">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                  isActive(item.href)
                    ? "bg-indigo-50 text-indigo-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold uppercase text-indigo-800">
              {user.name.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
              <p className="truncate text-[11px] capitalize text-slate-500">{roleLabel}</p>
            </div>
            <button type="button" onClick={logout} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600" title="Sign out" aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top app bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-700 text-white">
              <Church className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight text-slate-900">Grace Attendance</span>
              <span className="block truncate text-[11px] capitalize leading-tight text-slate-400">
                {user.name} · {roleLabel}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 active:bg-slate-200"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="mx-auto flex max-w-lg items-stretch px-1">
          {mobilePrimary.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition active:bg-slate-100",
                  active ? "text-indigo-700" : "text-slate-500",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full transition",
                    active ? "bg-indigo-100" : "",
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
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
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition active:bg-slate-100",
                overflowActive ? "text-indigo-700" : "text-slate-500",
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition",
                  overflowActive ? "bg-indigo-100" : "",
                )}
              >
                <MoreHorizontal className="h-[18px] w-[18px]" />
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
            className="absolute inset-0 bg-slate-950/40"
            onClick={() => setMoreOpen(false)}
            aria-label="Close menu"
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
              <div className="min-w-0">
                <p className="text-base font-semibold text-slate-900">More</p>
                <p className="truncate text-xs capitalize text-slate-500">
                  {user.name} · {roleLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 active:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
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
                      "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-xs font-medium transition active:scale-[0.98]",
                      active
                        ? "border-indigo-200 bg-indigo-50 text-indigo-800"
                        : "border-slate-200 bg-white text-slate-700",
                    )}
                  >
                    <Icon className="h-5 w-5" />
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
