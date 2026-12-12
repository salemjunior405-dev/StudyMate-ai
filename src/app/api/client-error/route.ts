import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const cut = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : null);

/**
 * Enregistre une erreur survenue dans le navigateur d'un visiteur (page d'erreur, erreur JavaScript).
 * Ouvert sans connexion (l'erreur peut arriver avant), donc borné : textes tronqués, 60 enregistrements
 * par minute au maximum, 1000 conservés.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const message = cut(body?.message, 500);
  if (!message) return new NextResponse(null, { status: 204 });
  const admin = createAdminClient();
  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { count } = await admin.from("client_errors").select("id", { count: "exact", head: true }).gte("created_at", minuteAgo);
  if ((count ?? 0) >= 60) return new NextResponse(null, { status: 204 });
  const { data: { user } } = await (await createClient()).auth.getUser().catch(() => ({ data: { user: null } }));
  await admin.from("client_errors").insert({
    message,
    digest: cut(body?.digest, 100),
    url: cut(body?.url, 300),
    user_agent: cut(req.headers.get("user-agent"), 300),
    user_id: user?.id ?? null,
  });
  if (Math.random() < 0.05) {
    const { data: old } = await admin.from("client_errors").select("id").order("id", { ascending: false }).range(1000, 1000);
    if (old?.[0]) await admin.from("client_errors").delete().lte("id", old[0].id);
  }
  return new NextResponse(null, { status: 204 });
}
