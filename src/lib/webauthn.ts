import "server-only";
import { cookies } from "next/headers";
import { hmacHex, signUnlock, UNLOCK_COOKIE, unlockCookieOptions } from "@/lib/lock";

/** Défi WebAuthn à usage unique, gardé dans un cookie httpOnly signé (5 min). */
const CHALLENGE_COOKIE = "sm_wa";
type Purpose = "register" | "unlock" | "disable";

/**
 * Application Android ScolarIA : dans l'appli, l'empreinte est demandée par Android au nom de l'appli,
 * qui se présente avec l'empreinte SHA-256 de son certificat de signature (le même que dans
 * public/.well-known/assetlinks.json). Seule NOTRE appli signée produit cette origine.
 */
export const ANDROID_APP_ORIGIN = "android:apk-key-hash:ErrW0R-1ufHR9lx7J4orgUZrHb2mhexNJFMUo1UVYps";

export function rp(req: Request) {
  const url = new URL(req.url);
  return { rpID: url.hostname, origin: [url.origin, ANDROID_APP_ORIGIN], rpName: "ScolarIA" };
}

export async function saveChallenge(challenge: string, userId: string, purpose: Purpose) {
  const payload = `${challenge}|${userId}|${purpose}|${Date.now() + 5 * 60_000}`;
  const value = `${Buffer.from(payload).toString("base64url")}.${await hmacHex("wa|" + payload)}`;
  (await cookies()).set(CHALLENGE_COOKIE, value, { ...unlockCookieOptions, path: "/api/lock", maxAge: 300, sameSite: "strict" });
}

/** Lit ET efface le défi : il ne peut servir qu'une fois. */
export async function takeChallenge(userId: string, purpose: Purpose): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(CHALLENGE_COOKIE)?.value;
  jar.set(CHALLENGE_COOKIE, "", { ...unlockCookieOptions, path: "/api/lock", maxAge: 0 });
  if (!raw) return null;
  const [b64, sig] = raw.split(".");
  const payload = Buffer.from(b64 ?? "", "base64url").toString();
  if (!sig || sig !== (await hmacHex("wa|" + payload))) return null;
  const [challenge, uid, p, exp] = payload.split("|");
  if (uid !== userId || p !== purpose || Number(exp) < Date.now()) return null;
  return challenge;
}

export async function grantUnlock(userId: string) {
  (await cookies()).set(UNLOCK_COOKIE, await signUnlock(userId), unlockCookieOptions);
}

export const b64url = {
  enc: (u: Uint8Array) => Buffer.from(u).toString("base64url"),
  dec: (s: string) => new Uint8Array(Buffer.from(s, "base64url")),
};
