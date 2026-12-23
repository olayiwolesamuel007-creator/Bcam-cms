"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

function resolveIsDark() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/**
 * Toggles between light and dark and remembers the choice. The visible glyph is
 * chosen in CSS (see globals.css), so it is correct before hydration.
 */
export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const next = resolveIsDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage can be unavailable in private browsing; the theme still applies.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("icon-btn theme-toggle", className)}
      aria-label="Toggle light or dark theme"
      title="Toggle theme"
    >
      <Sun className="theme-icon-sun h-4 w-4" aria-hidden />
      <Moon className="theme-icon-moon h-4 w-4" aria-hidden />
    </button>
  );
}
