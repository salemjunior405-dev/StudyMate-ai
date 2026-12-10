import { cookies } from "next/headers";
import { readUnlock, UNLOCK_COOKIE } from "@/lib/lock";
import "server-only";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { effectivePlan, type Plan } from "@/lib/plans";
import { isLocale, type Locale } from "@/lib/i18n/dict";
import { AIError } from "@/lib/ai/claude";

/** Codes d'erreur renvoyés au client, traduits côté interface (clé dans dict.err). */
export type ErrCode = "unauthorized" | "rateLimited" | "quota" | "tooLong" | "unreadable" | "tooLarge" | "ai" | "refused" | "notFound" | "generic" | "badRequest" | "locked";

export function apiError(code: ErrCode, status: number) {
  return NextResponse.json({ error: code }, { status });
}

export function aiErrorResponse(e: unknown) {
  if (e instanceof AIError) {
    if (e.code === "refused") return apiError("refused", 422);
    if (e.code === "unreadable") return apiError("unreadable", 422);
    if (e.code === "truncated") return apiError("tooLong", 413);
    if (e.code === "rate_limited") return apiError("rateLimited", 429);
  }
  console.error("[api] AI failure", e);
  return apiError("ai", 503);
}

export type Ctx = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  plan: Plan;
  locale: Locale;
  studyLevel: string;
};

/** Authentifie la requête et charge le profil. Toutes les lectures suivantes passent par la RLS. */
export async function requireUser(): Promise<Ctx | NextResponse> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return apiError("unauthorized", 401);
  if (await isLocked(supabase, user.id)) return apiError("locked", 423);
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, plan_expires_at, locale, study_level")
    .eq("id", user.id)
    .single();
  return {
    supabase,
    userId: user.id,
    plan: effectivePlan(profile?.plan, profile?.plan_expires_at),
    locale: isLocale(profile?.locale) ? profile.locale : "fr",
    studyLevel: profile?.study_level ?? "licence",
  };
}

export async function loadCourse(ctx: Ctx, courseId: string) {
  const { data } = await ctx.supabase.from("courses").select("id, title, content, source_type").eq("id", courseId).single();
  return data;
}

export const isUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Verrou actif (au moins un appareil enregistré) et pas de déverrouillage valide ? */
export async function isLocked(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data } = await supabase.from("passkeys").select("id").eq("user_id", userId).limit(1);
  if (!data?.length) return false;
  return (await readUnlock((await cookies()).get(UNLOCK_COOKIE)?.value, userId)) === null;
}
