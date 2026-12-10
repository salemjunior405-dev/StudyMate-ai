/** Limites par offre. Centralisées ici : le backend est la seule source d'autorité. */
export type Plan = "free" | "premium" | "premium_annual";
export const PLANS: Plan[] = ["free", "premium", "premium_annual"];

/** Voix naturelle comptée en secondes, estimées d'après la longueur du texte (~15 caractères lus par seconde). */
export const VOICE_CHARS_PER_SECOND = 15;
export const voiceSecondsFor = (text: string) => Math.max(2, Math.ceil(text.length / VOICE_CHARS_PER_SECOND));

export const PLAN_LIMITS = {
  free: {
    aiGenerationsPerMonth: 20,
    maxPdfBytes: 10 * 1024 * 1024,
    maxCourseChars: 100_000,
    tutorHistoryMessages: 10,
    historyItems: 10,
    flashcardsPerDeck: 15,
    voiceSecondsPerMonth: 3 * 60,
    ocrAllowed: true,
  },
  premium: {
    aiGenerationsPerMonth: 500,
    maxPdfBytes: 25 * 1024 * 1024,
    maxCourseChars: 400_000,
    tutorHistoryMessages: 40,
    historyItems: Infinity,
    flashcardsPerDeck: 40,
    voiceSecondsPerMonth: 100 * 60,
    ocrAllowed: true,
  },
  premium_annual: {
    aiGenerationsPerMonth: 1000,
    maxPdfBytes: 25 * 1024 * 1024,
    maxCourseChars: 800_000,
    tutorHistoryMessages: 80,
    historyItems: Infinity,
    flashcardsPerDeck: 60,
    voiceSecondsPerMonth: 300 * 60,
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
