const MINUTE = 60_000;
const DAY = 86_400_000;

export const DEFAULT_TIMEZONE = process.env.CHURCH_TIMEZONE || "Africa/Lagos";

/** Returns YYYY-MM-DD for an instant in a given IANA timezone. */
export function dateKeyInTimeZone(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Converts YYYY-MM-DD into the UTC-midnight Date used by Prisma @db.Date fields. */
export function dateKeyToUtcDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function dateToKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayDateOnly(timeZone = DEFAULT_TIMEZONE): Date {
  return dateKeyToUtcDate(dateKeyInTimeZone(new Date(), timeZone));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

export function addUtcDaysToKey(key: string, days: number): string {
  return dateToKey(addDays(dateKeyToUtcDate(key), days));
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function differenceInCalendarDays(later: Date, earlier: Date): number {
  return Math.round((startOfUtcDay(later).getTime() - startOfUtcDay(earlier).getTime()) / DAY);
}

export interface WorkerTimingRules {
  graceMinutes: number;
  cutoffMinutes: number;
  earlyMinutes?: number;
}

export type WorkerTimingResult = "early" | "on_time" | "late" | "blocked";

/**
 * Worker timing relative to program start.
 * early: at least 10 minutes before start
 * on_time: from 10 minutes before start through the grace window (inclusive)
 * late: after grace through the QR cutoff (inclusive)
 * blocked: after cutoff; QR check-in is not allowed
 */
export function classifyWorkerCheckIn(
  checkInAt: Date,
  startAt: Date,
  rules: WorkerTimingRules,
): WorkerTimingResult {
  const minutesFromStart = (checkInAt.getTime() - startAt.getTime()) / MINUTE;
  const earlyMinutes = rules.earlyMinutes ?? 10;
  if (minutesFromStart <= -earlyMinutes) return "early";
  if (minutesFromStart <= rules.graceMinutes) return "on_time";
  if (minutesFromStart <= rules.cutoffMinutes) return "late";
  return "blocked";
}

export function isWorkerQrBlocked(
  checkInAt: Date,
  startAt: Date,
  cutoffMinutes: number,
): boolean {
  return (checkInAt.getTime() - startAt.getTime()) / MINUTE > cutoffMinutes;
}

/** Formats a date for display without accidentally shifting @db.Date values. */
export function formatDateOnly(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}

export function formatDateTime(date: Date | string | null | undefined, timeZone = DEFAULT_TIMEZONE): string {
  if (!date) return "—";
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(value);
}
