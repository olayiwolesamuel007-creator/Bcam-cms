import { describe, expect, it } from "vitest";
import {
  addDays,
  classifyWorkerCheckIn,
  dateKeyInTimeZone,
  dateKeyToUtcDate,
  isWorkerQrBlocked,
} from "./time";

const start = new Date("2026-12-21T10:00:00.000Z");
const rules = { graceMinutes: 10, cutoffMinutes: 20 };

describe("classifyWorkerCheckIn", () => {
  it("is early at 10 or more minutes before start", () => {
    expect(classifyWorkerCheckIn(new Date("2026-12-21T09:50:00.000Z"), start, rules)).toBe("early");
    expect(classifyWorkerCheckIn(new Date("2026-12-21T09:49:59.000Z"), start, rules)).toBe("early");
  });

  it("is on time from 10 minutes before through the grace window", () => {
    expect(classifyWorkerCheckIn(new Date("2026-12-21T09:51:00.000Z"), start, rules)).toBe("on_time");
    expect(classifyWorkerCheckIn(start, start, rules)).toBe("on_time");
    expect(classifyWorkerCheckIn(new Date("2026-12-21T10:10:00.000Z"), start, rules)).toBe("on_time");
  });

  it("is late after grace through the cutoff", () => {
    expect(classifyWorkerCheckIn(new Date("2026-12-21T10:10:01.000Z"), start, rules)).toBe("late");
    expect(classifyWorkerCheckIn(new Date("2026-12-21T10:20:00.000Z"), start, rules)).toBe("late");
  });

  it("is blocked after the cutoff", () => {
    expect(classifyWorkerCheckIn(new Date("2026-12-21T10:20:01.000Z"), start, rules)).toBe("blocked");
    expect(isWorkerQrBlocked(new Date("2026-12-21T10:20:00.000Z"), start, 20)).toBe(false);
    expect(isWorkerQrBlocked(new Date("2026-12-21T10:20:01.000Z"), start, 20)).toBe(true);
  });
});

describe("timezone date helpers", () => {
  it("resolves calendar dates in the church timezone", () => {
    const instant = new Date("2026-12-21T23:30:00.000Z");
    expect(dateKeyInTimeZone(instant, "UTC")).toBe("2026-12-21");
    expect(dateKeyInTimeZone(instant, "Africa/Lagos")).toBe("2026-12-22");
  });

  it("adds days to UTC date-only values without drift", () => {
    const date = dateKeyToUtcDate("2026-12-21");
    expect(addDays(date, 14).toISOString()).toBe("2027-01-04T00:00:00.000Z");
  });
});
