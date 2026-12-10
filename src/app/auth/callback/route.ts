import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Liens des e-mails (confirmation d'inscription, réinitialisation du mot de passe) : échange le code contre une session. */
const ALLOWED_NEXT = new Set(["/dashboard", "/reset-password"]);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/dashboard";
  const next = ALLOWED_NEXT.has(nextParam) ? nextParam : "/dashboard";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  const dest = next === "/reset-password" ? "/forgot-password?expired=1" : "/login?error=confirm";
  return NextResponse.redirect(new URL(dest, url.origin));
}
