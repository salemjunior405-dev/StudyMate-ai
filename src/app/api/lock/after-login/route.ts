import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { grantUnlock } from "@/lib/webauthn";

/**
 * Juste après une connexion par mot de passe, l'application est déverrouillée (le mot de passe est une preuve).
 * Accordé seulement si la dernière connexion date de moins de 2 minutes.
 */
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.last_sign_in_at) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (Date.now() - new Date(user.last_sign_in_at).getTime() > 2 * 60_000) return NextResponse.json({ ok: false });
  await grantUnlock(user.id);
  return NextResponse.json({ ok: true });
}
