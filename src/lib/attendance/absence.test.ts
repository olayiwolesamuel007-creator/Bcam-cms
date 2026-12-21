import { describe, expect, it } from "vitest";
import { computeConsecutiveAbsences, type AbsenceRecord } from "./absence";

const programs = [{ id: "p1" }, { id: "p2" }, { id: "p3" }];

function map(entries: Record<string, AbsenceRecord | undefined>) {
  return new Map<string, AbsenceRecord | undefined>(Object.entries(entries));
}

describe("computeConsecutiveAbsences", () => {
  it("counts missing records and explicit absences", () => {
    expect(computeConsecutiveAbsences(programs, map({}))).toBe(3);
    expect(
      computeConsecutiveAbsences(
        programs,
        map({
          p1: { status: "absent", isExcused: false },
          p2: { status: "absent", isExcused: false },
          p3: { status: "absent", isExcused: false },
        }),
      ),
    ).toBe(3);
  });

  it("resets the streak when a member attends", () => {
    expect(
      computeConsecutiveAbsences(
        programs,
        map({
          p1: { status: "absent", isExcused: false },
          p2: { status: "absent", isExcused: false },
          p3: { status: "present", isExcused: false },
        }),
      ),
    ).toBe(0);
  });

  it("only counts absences after the most recent attendance", () => {
    expect(
      computeConsecutiveAbsences(
        programs,
        map({
          p1: { status: "present", isExcused: false },
          p2: { status: "absent", isExcused: false },
        }),
      ),
    ).toBe(2);
  });

  it("resets the streak on an excused absence", () => {
    expect(
      computeConsecutiveAbsences(
        programs,
        map({
          p1: { status: "absent", isExcused: false },
          p2: { status: "absent", isExcused: true },
          p3: { status: "absent", isExcused: false },
        }),
      ),
    ).toBe(1);
  });

  it("returns 0 for no programs", () => {
    expect(computeConsecutiveAbsences([], map({}))).toBe(0);
  });
});
