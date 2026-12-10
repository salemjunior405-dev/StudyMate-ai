import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLAN_LIMITS, type Plan } from "@/lib/plans";

export type UsageKind = "summary" | "quiz" | "flashcards" | "tutor" | "ocr" | "tts";

/** Consomme un crédit de façon atomique (fonction SQL). Retourne l'id à rembourser en cas d'échec, ou null si quota atteint. */
export async function consumeCredit(userId: string, kind: UsageKind, plan: Plan): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("consume_ai_credit", {
    p_user: userId,
    p_kind: kind,
    p_limit: kind === "tts" ? PLAN_LIMITS[plan].voiceClipsPerMonth : PLAN_LIMITS[plan].aiGenerationsPerMonth,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Rembourse un crédit quand la génération a échoué (l'étudiant ne paie pas une erreur du service). */
export async function refundCredit(usageId: string) {
  const admin = createAdminClient();
  await admin.from("ai_usage").delete().eq("id", usageId);
}
