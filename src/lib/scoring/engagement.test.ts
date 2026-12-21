import { describe, expect, it } from "vitest";
import { bandForScore, computeEngagementScore } from "./engagement";

const weights = { attendance: 0.4, recency: 0.3, consistency: 0.2, variety: 0.1 };
const now = new Date("2026-12-21T12:00:00.000Z");

function makePrograms(count: number, typeCount = 2) {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    programTypeId: `t${(index % typeCount) + 1}`,
    date: new Date(now.getTime() - (count - index) * 7 * 86_400_000),
    startTime: new Date(now.getTime() - (count - index) * 7 * 86_400_000 + 3_600_000),
  }));
}

describe("computeEngagementScore", () => {
  it("gives a top score to a member who attended everything recently", () => {
    const programs = makePrograms(4, 2);
    const attendance = programs.map((program) => ({ programId: program.id, status: "present", isExcused: false }));
    const result = computeEngagementScore({ programs, attendance, weights, now });
    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.band).toBe("Engaged");
    expect(result.streak).toBe(4);
  });

  it("drops when recent programs are missed", () => {
    const programs = makePrograms(4, 2);
    const attendance = programs.slice(0, 3).map((program) => ({ programId: program.id, status: "present", isExcused: false }));
    const result = computeEngagementScore({ programs, attendance, weights, now });
    expect(result.streak).toBe(0);
    expect(result.score).toBeLessThan(90);
  });

  it("does not count excused absences as attendance", () => {
    const programs = makePrograms(2, 1);
    const attendance = programs.map((program) => ({ programId: program.id, status: "absent", isExcused: true }));
    const result = computeEngagementScore({ programs, attendance, weights, now });
    expect(result.score).toBe(0);
    expect(result.band).toBe("At-risk");
  });

  it("returns 0 when there are no held programs", () => {
    const result = computeEngagementScore({ programs: [], attendance: [], weights, now });
    expect(result.score).toBe(0);
    expect(result.recencyDays).toBeNull();
  });

  it("maps bands at the documented thresholds", () => {
    expect(bandForScore(90)).toBe("Engaged");
    expect(bandForScore(70)).toBe("Stable");
    expect(bandForScore(50)).toBe("Slipping");
    expect(bandForScore(49.99)).toBe("At-risk");
  });
});
