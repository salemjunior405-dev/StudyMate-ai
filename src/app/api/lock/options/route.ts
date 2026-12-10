import { NextResponse } from "next/server";
import { generateAuthenticationOptions, generateRegistrationOptions } from "@simplewebauthn/server";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";
import { createClient } from "@/lib/supabase/server";
import { rp, saveChallenge } from "@/lib/webauthn";

export const runtime = "nodejs";

/** Options WebAuthn. purpose = register (activer / ajouter cet appareil) | unlock | disable. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const purpose = body?.purpose;
  if (!["register", "unlock", "disable"].includes(purpose)) return NextResponse.json({ error: "badRequest" }, { status: 400 });
  const { rpID, rpName } = rp(req);
  const { data: keys } = await supabase.from("passkeys").select("credential_id, transports").eq("user_id", user.id);
  const creds = (keys ?? []).map((k) => ({ id: k.credential_id as string, transports: (k.transports ?? []) as AuthenticatorTransportFuture[] }));

  if (purpose === "register") {
    const options = await generateRegistrationOptions({
      rpName, rpID,
      userName: user.email ?? user.id,
      userID: new TextEncoder().encode(user.id),
      attestationType: "none",
      excludeCredentials: creds,
      // empreinte, visage ou code de CE téléphone ; vérification de l'utilisateur obligatoire
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
    });
    await saveChallenge(options.challenge, user.id, "register");
    return NextResponse.json(options);
  }
  if (!creds.length) return NextResponse.json({ error: "noDevice" }, { status: 400 });
  const options = await generateAuthenticationOptions({ rpID, allowCredentials: creds, userVerification: "required" });
  await saveChallenge(options.challenge, user.id, purpose);
  return NextResponse.json(options);
}
