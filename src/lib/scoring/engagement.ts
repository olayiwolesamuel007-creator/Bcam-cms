export interface EngagementWeights {
  attendance: number;
  recency: number;
  consistency: number;
  variety: number;
}

export interface ScoringProgram {
  id: string;
  programTypeId: string;
  /** Program calendar date (UTC midnight is fine). */
  date: Date;
  /** Program start instant; used for recency when available. */
  startTime?: Date;
}

export interface ScoringAttendance {
  programId: string;
  status: string;
  isExcused: boolean;
}

export type EngagementBand = "Engaged" | "Stable" | "Slipping" | "At-risk";

export interface EngagementResult {
  score: number;
  band: EngagementBand;
  attendanceRate: number;
  recencyDays: number | null;
  streak: number;
  components: {
    attendance: number;
    recency: number;
    consistency: number;
    variety: number;
  };
}

const DAY = 24 * 60 * 60 * 1000;

export function bandForScore(score: number): EngagementBand {
  if (score >= 90) return "Engaged";
  if (score >= 70) return "Stable";
  if (score >= 50) return "Slipping";
  return "At-risk";
}

/**
 * Score 0-100 from programs held in the recent window (caller supplies ~90 days).
 * - attendance: share of eligible programs attended (not absent, not excused)
 * - recency: 1 within 7 days, declining linearly to 0 at 60 days
 * - consistency: trailing consecutive attended programs, capped at 4
 * - variety: distinct program types attended / up to 4 types held
 */
export function computeEngagementScore(input: {
  programs: ScoringProgram[];
  attendance: ScoringAttendance[];
  weights: EngagementWeights;
  joinDate?: Date | null;
  now?: Date;
}): EngagementResult {
  const now = input.now ?? new Date();
  const attendedByProgram = new Map<string, ScoringAttendance>();
  for (const record of input.attendance) {
    if (!record.isExcused && record.status !== "absent") {
      attendedByProgram.set(record.programId, record);
    }
  }

  const programs = input.programs
    .filter((program) => !input.joinDate || program.date.getTime() >= input.joinDate.getTime())
    .slice()
    .sort((a, b) => {
      const left = (a.startTime ?? a.date).getTime();
      const right = (b.startTime ?? b.date).getTime();
      return left - right;
    });

  const attendedPrograms = programs.filter((program) => attendedByProgram.has(program.id));

  const attendanceRate = programs.length > 0 ? attendedPrograms.length / programs.length : 0;

  let recencyDays: number | null = null;
  let recencyScore = 0;
  if (attendedPrograms.length > 0) {
    const latest = attendedPrograms[attendedPrograms.length - 1];
    const latestAt = latest.startTime ?? latest.date;
    recencyDays = Math.max(0, Math.floor((now.getTime() - latestAt.getTime()) / DAY));
    recencyScore = recencyDays <= 7 ? 1 : recencyDays >= 60 ? 0 : 1 - (recencyDays - 7) / 53;
  }

  let streak = 0;
  for (let index = programs.length - 1; index >= 0; index -= 1) {
    if (attendedByProgram.has(programs[index].id)) streak += 1;
    else break;
  }
  const consistencyScore = Math.min(streak, 4) / 4;

  const heldTypes = new Set(programs.map((program) => program.programTypeId));
  const attendedTypes = new Set(attendedPrograms.map((program) => program.programTypeId));
  const varietyDenominator = Math.max(1, Math.min(4, heldTypes.size));
  const varietyScore = Math.min(1, attendedTypes.size / varietyDenominator);

  const weights = input.weights;
  const weightSum = weights.attendance + weights.recency + weights.consistency + weights.variety;
  const weighted =
    weights.attendance * attendanceRate +
    weights.recency * recencyScore +
    weights.consistency * consistencyScore +
    weights.variety * varietyScore;
  const rawScore = weightSum > 0 ? (weighted / weightSum) * 100 : 0;
  const score = Math.round(Math.min(100, Math.max(0, rawScore)) * 100) / 100;

  return {
    score,
    band: bandForScore(score),
    attendanceRate: Math.round(attendanceRate * 10000) / 10000,
    recencyDays,
    streak,
    components: {
      attendance: Math.round(attendanceRate * 100) / 100,
      recency: Math.round(recencyScore * 100) / 100,
      consistency: Math.round(consistencyScore * 100) / 100,
      variety: Math.round(varietyScore * 100) / 100,
    },
  };
}
