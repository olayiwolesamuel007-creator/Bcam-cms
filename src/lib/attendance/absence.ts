export interface AbsenceProgram {
  id: string;
}

export interface AbsenceRecord {
  status: string;
  isExcused: boolean;
}

/**
 * Counts consecutive missed programs from oldest to newest.
 * - missing record or status "absent" => miss (streak + 1)
 * - excused record => resets the streak
 * - any attended status => resets the streak
 */
export function computeConsecutiveAbsences(
  programsOldestFirst: AbsenceProgram[],
  recordsByProgram: Map<string, AbsenceRecord | undefined>,
): number {
  let streak = 0;
  for (const program of programsOldestFirst) {
    const record = recordsByProgram.get(program.id);
    if (!record) {
      streak += 1;
    } else if (record.isExcused) {
      streak = 0;
    } else if (record.status === "absent") {
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return streak;
}
