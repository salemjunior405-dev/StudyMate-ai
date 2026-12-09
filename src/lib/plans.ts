/** Limites par offre. Centralisées ici : le backend est la seule source d'autorité. */
export type Plan = "free" | "premium";

export const PLAN_LIMITS = {
  free: {
    aiGenerationsPerMonth: 20,
    maxPdfBytes: 5 * 1024 * 1024,
    maxCourseChars: 60_000,
    tutorHistoryMessages: 10,
    historyItems: 10,
    ocrAllowed: true,
  },
  premium: {
    aiGenerationsPerMonth: 300,
    maxPdfBytes: 25 * 1024 * 1024,
    maxCourseChars: 400_000,
    tutorHistoryMessages: 40,
    historyItems: Infinity,
    ocrAllowed: true,
  },
} as const satisfies Record<Plan, unknown>;

export function effectivePlan(plan: string | null | undefined, expiresAt: string | null | undefined): Plan {
  if (plan !== "premium") return "free";
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) return "free";
  return "premium";
}

export const STUDY_LEVELS = ["lycee", "licence", "master", "doctorat"] as const;
export type StudyLevel = (typeof STUDY_LEVELS)[number];
