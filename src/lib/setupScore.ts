export interface SetupScore {
  total: number;       // 0–100
  resume: number;      // 0–20
  companies: number;   // 0–30
  preferences: number; // 0–30
  schedule: number;    // 0–10
  ratings: number;     // 0–10
}

export interface SetupScoreInput {
  resumeCount: number;
  companyCount: number;
  targetRoles: string[];
  seniorityLevels: string[];
  keywords: string[];
  scheduleEnabled: boolean;
  ratedJobCount: number;
}

export function computeSetupScore(input: SetupScoreInput): SetupScore {
  const resume = input.resumeCount >= 1 ? 20 : 0;

  // Partial credit: 1 company = 6pts (unlocks pipeline), full credit at 5 companies = 30pts
  const companies = Math.round((Math.min(input.companyCount, 5) / 5) * 30);

  const preferences =
    (input.targetRoles.length > 0 ? 10 : 0) +
    (input.seniorityLevels.length > 0 ? 10 : 0) +
    (input.keywords.length > 0 ? 10 : 0);

  const schedule = input.scheduleEnabled ? 10 : 0;

  const ratings = input.ratedJobCount >= 5 ? 10 : 0; // at least 5 rated jobs

  return {
    resume,
    companies,
    preferences,
    schedule,
    ratings,
    total: resume + companies + preferences + schedule + ratings,
  };
}

// Segment colours — vivid but complementary to the indigo/gray palette
export const SCORE_COLORS = {
  resume:      "#818cf8", // indigo-400
  companies:   "#34d399", // emerald-400
  preferences: "#a78bfa", // violet-400
  schedule:    "#fbbf24", // amber-400
  ratings:     "#fb7185", // rose-400
} as const;

export const SCORE_MAX = {
  resume: 20,
  companies: 30,
  preferences: 30,
  schedule: 10,
  ratings: 10,
} as const;

// Minimum score to consider a step "earned" (checkmark + unlocks run).
// Companies only requires 1 company (6pts); all others require full score.
export const SCORE_EARNED_AT = {
  resume: 20,
  companies: 6,
  preferences: 30,
  schedule: 10,
  ratings: 10,
} as const;
