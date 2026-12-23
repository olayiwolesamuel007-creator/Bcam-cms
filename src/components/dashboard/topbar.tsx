"use client";

import { usePathname } from "next/navigation";
import type { NavItem } from "@/components/dashboard/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

/** Minimal desktop top bar: current section on the left, appearance on the right. */
export function Topbar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const current =
    [...items]
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ?? items[0];

  return (
    <header className="sticky top-0 z-30 hidden h-14 items-center justify-between gap-4 border-b border-line bg-canvas px-8 lg:flex lg:px-10">
      <p className="truncate text-sm font-medium text-ink">{current?.label ?? "Dashboard"}</p>
      <ThemeToggle />
    </header>
  );
}
