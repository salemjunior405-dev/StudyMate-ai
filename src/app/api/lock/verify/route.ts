import { NextResponse } from "next/server";
import { verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { AuthenticationResponseJSON, AuthenticatorTransportFuture, RegistrationResponseJSON } from "@simplewebauthn/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { b64url, grantUnlock, rp, takeChallenge } from "@/lib/webauthn";
import { UNLOCK_COOKIE } from "@/lib/lock";
import { cookies } from "next/headers";

export const runtime = "nodejs";

/**
 * Vérifie la réponse de l'appareil (signature + empreinte/code exigés) puis :
 *  register → enregistre l'appareil et déverrouille ; unlock → déverrouille ; disable → supprime tous les appareils.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const purpose = body?.purpose as "register" | "unlock" | "disable";
  if (!["register", "unlock", "disable"].includes(purpose) || !body?.response) return NextResponse.json({ error: "badRequest" }, { status: 400 });
  const challenge = await takeChallenge(user.id, purpose);
  if (!challenge) return NextResponse.json({ error: "expired" }, { status: 400 });
  const { rpID, origin } = rp(req);
  const admin = createAdminClient();

  try {
    if (purpose === "register") {
      const v = await verifyRegistrationResponse({
        response: body.response as RegistrationResponseJSON,
        expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      });
      if (!v.verified) return NextResponse.json({ error: "failed" }, { status: 400 });
      const c = v.registrationInfo.credential;
      const label = String(body.label ?? "").slice(0, 80) || null;
      const { error } = await admin.from("passkeys").insert({
        user_id: user.id, credential_id: c.id, public_key: b64url.enc(c.publicKey), counter: c.counter,
        transports: c.transports ?? [], device_label: label,
      });
      if (error) return NextResponse.json({ error: "failed" }, { status: 400 });
      await grantUnlock(user.id);
      return NextResponse.json({ ok: true });
    }

    const resp = body.response as AuthenticationResponseJSON;
    const { data: key } = await admin.from("passkeys").select("id, credential_id, public_key, counter, transports")
      .eq("user_id", user.id).eq("credential_id", resp.id).maybeSingle();
    if (!key) return NextResponse.json({ error: "failed" }, { status: 400 });
    const v = await verifyAuthenticationResponse({
      response: resp, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: key.credential_id, publicKey: b64url.dec(key.public_key), counter: Number(key.counter), transports: key.transports as AuthenticatorTransportFuture[] },
    });
    if (!v.verified) return NextResponse.json({ error: "failed" }, { status: 400 });
    await admin.from("passkeys").update({ counter: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq("id", key.id);

    if (purpose === "disable") {
      await admin.from("passkeys").delete().eq("user_id", user.id);
      (await cookies()).set(UNLOCK_COOKIE, "", { path: "/", maxAge: 0 });
      return NextResponse.json({ ok: true });
    }
    await grantUnlock(user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[lock] verify", (e as Error).message);
    return NextResponse.json({ error: "failed" }, { status: 400 });
  }
}
