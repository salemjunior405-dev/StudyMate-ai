/**
 * Jeton « application déverrouillée » (cookie httpOnly), signé HMAC-SHA256 avec WebCrypto :
 * utilisable dans le middleware (edge) comme côté serveur (Node).
 * Format : `${userId}.${expirationMs}.${signatureHex}`. Expire après 30 min sans activité (renouvelé à chaque page).
 */
export const UNLOCK_COOKIE = "sm_unlock";
export const IDLE_MS = 30 * 60 * 1000;

const enc = new TextEncoder();
let keyPromise: Promise<CryptoKey> | null = null;
function key() {
  // dérivée d'un secret serveur déjà présent : rien de plus à configurer
  const secret = `studymate-app-lock|${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`;
  return (keyPromise ??= crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]));
}
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

export async function hmacHex(data: string) {
  return hex(await crypto.subtle.sign("HMAC", await key(), enc.encode(data)));
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function signUnlock(userId: string, now = Date.now()) {
  const exp = now + IDLE_MS;
  return `${userId}.${exp}.${await hmacHex(`${userId}.${exp}`)}`;
}

/** Renvoie l'expiration si le jeton est valide pour cet utilisateur, sinon null. */
export async function readUnlock(token: string | undefined, userId: string, now = Date.now()): Promise<number | null> {
  if (!token) return null;
  const [uid, expS, sig] = token.split(".");
  const exp = Number(expS);
  if (uid !== userId || !Number.isFinite(exp) || exp < now || !sig) return null;
  return safeEqual(sig, await hmacHex(`${uid}.${exp}`)) ? exp : null;
}

export const unlockCookieOptions = {
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/",
};
