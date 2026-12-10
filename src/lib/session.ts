import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { effectivePlan, PLAN_LIMITS } from "@/lib/plans";

/** Utilisateur + profil pour les Server Components des pages protégées.
 *  Mis en cache pour la durée d'une requête : la mise en page et la page ne refont pas les mêmes appels. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  const plan = effectivePlan(profile?.plan, profile?.plan_expires_at);
  return { supabase, user, profile, plan, limits: PLAN_LIMITS[plan] };
});

export async function monthlyUsage(supabase: Awaited<ReturnType<typeof createClient>>) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { count } = await supabase.from("ai_usage").select("id", { count: "exact", head: true }).gte("created_at", start.toISOString()).neq("kind", "tts");
  return count ?? 0;
}

/** Secondes de voix naturelle utilisées ce mois-ci. */
export async function monthlyVoiceUsage(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.rpc("voice_seconds_used");
  return typeof data === "number" ? data : 0;
}
