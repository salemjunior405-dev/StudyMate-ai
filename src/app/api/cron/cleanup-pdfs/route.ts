import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Supprime les PDF restés dans le stockage plus d'une heure (import interrompu).
 * Garde aussi la base active chaque jour (offre gratuite Supabase : pause après 7 jours sans activité).
 * Appelée par Vercel Cron (voir vercel.json) avec l'en-tête Authorization: Bearer CRON_SECRET.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  // requête quotidienne sur la base : le projet Supabase gratuit n'est jamais mis en pause pour inactivité
  await admin.from("profiles").select("id", { head: true, count: "exact" }).limit(1);
  const cutoff = Date.now() - 60 * 60 * 1000;
  const { data: folders, error } = await admin.storage.from("course-pdfs").list("", { limit: 1000 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  let removed = 0;
  for (const folder of folders ?? []) {
    const { data: files } = await admin.storage.from("course-pdfs").list(folder.name, { limit: 1000 });
    const stale = (files ?? []).filter((f) => f.created_at && new Date(f.created_at).getTime() < cutoff).map((f) => `${folder.name}/${f.name}`);
    if (stale.length) {
      await admin.storage.from("course-pdfs").remove(stale);
      removed += stale.length;
    }
  }
  return NextResponse.json({ removed });
}
