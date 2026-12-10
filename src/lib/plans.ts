/** Limites par offre. Centralisées ici : le backend est la seule source d'autorité. */
export type Plan = "free" | "premium" | "premium_annual";
export const PLANS: Plan[] = ["free", "premium", "premium_annual"];

/** Une « lecture » de voix naturelle = un passage d'environ 30 secondes. */
export const VOICE_CLIP_SECONDS = 30;

export const PLAN_LIMITS = {
  free: {
    aiGenerationsPerMonth: 200,
    maxPdfBytes: 10 * 1024 * 1024,
    maxCourseChars: 100_000,
    tutorHistoryMessages: 10,
    historyItems: 10,
    flashcardsPerDeck: 15,
    voiceClipsPerMonth: 30,
    ocrAllowed: true,
  },
  premium: {
    aiGenerationsPerMonth: 500,
    maxPdfBytes: 25 * 1024 * 1024,
    maxCourseChars: 400_000,
    tutorHistoryMessages: 40,
    historyItems: Infinity,
    flashcardsPerDeck: 40,
    voiceClipsPerMonth: 200,
    ocrAllowed: true,
  },
  premium_annual: {
    aiGenerationsPerMonth: 1000,
    maxPdfBytes: 25 * 1024 * 1024,
    maxCourseChars: 800_000,
    tutorHistoryMessages: 80,
    historyItems: Infinity,
    flashcardsPerDeck: 60,
    voiceClipsPerMonth: 600,
    ocrAllowed: true,
  },
} as const satisfies Record<Plan, unknown>;

export const isPremium = (p: Plan) => p !== "free";

export function effectivePlan(plan: string | null | undefined, expiresAt: string | null | undefined): Plan {
  if (plan !== "premium" && plan !== "premium_annual") return "free";
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) return "free";
  return plan;
}

export const STUDY_LEVELS = ["lycee", "licence", "master", "doctorat"] as const;
export type StudyLevel = (typeof STUDY_LEVELS)[number];
