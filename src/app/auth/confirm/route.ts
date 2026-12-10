import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Liens des e-mails au format token_hash (voir supabase/templates) : fonctionnent même si
 * l'étudiant ouvre l'e-mail dans une autre appli ou un autre navigateur que celui de la demande.
 */
const TYPES: EmailOtpType[] = ["signup", "recovery", "email", "invite", "email_change"];

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  if (token_hash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash, type });
    if (!error) return NextResponse.redirect(new URL(type === "recovery" ? "/reset-password" : "/dashboard", url.origin));
  }
  const dest = type === "recovery" ? "/forgot-password?expired=1" : "/login?error=confirm";
  return NextResponse.redirect(new URL(dest, url.origin));
}
