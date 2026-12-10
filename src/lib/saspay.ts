import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Client SasPay (https://saspay.me) — page de paiement hébergée (Mobile Money, carte).
 *
 *  - Clé secrète : SASPAY_API_KEY (Authorization: Bearer). Une clé `sk_test_` passe par le bac à sable
 *    (sandbox-api.saspay.me) : l'hôte api.saspay.me traite TOUT appel comme réel, même avec une clé de test.
 *  - Webhooks : SASPAY_WEBHOOK_SECRET (signing_secret affiché une seule fois à la création du webhook).
 *  - Montants : chaînes décimales ("5500.00"), jamais de flottants.
 */
export const saspayConfigured = () => Boolean(process.env.SASPAY_API_KEY);

export function saspayBase() {
  // serveur factice des tests automatisés : jamais sur Vercel
  if (process.env.SASPAY_API_BASE && !process.env.VERCEL) return process.env.SASPAY_API_BASE.replace(/\/$/, "");
  const sandbox = (process.env.SASPAY_API_KEY ?? "").startsWith("sk_test_");
  return sandbox ? "https://sandbox-api.saspay.me/api/v1" : "https://api.saspay.me/api/v1";
}

type Envelope<T> = { success?: boolean; data?: T; error?: { message?: string; code?: string }; code?: number };

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; json: Envelope<T> | null }> {
  const res = await fetch(saspayBase() + path, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.SASPAY_API_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  return { ok: res.ok && json?.success === true, status: res.status, json };
}

export type CheckoutSession = { id: string; checkout_url: string; status?: string };
export type SessionStatus = { id: string; status: string; transaction_id: string | null; transaction_status: string | null };
export type Payment = {
  id: string;
  status: string;
  currency: string;
  requested_amount?: string;
  amounts?: { requested?: string; charged?: string; net?: string; currency?: string };
  checkout_session?: string | null;
  network?: string;
  network_code?: string;
  metadata?: Record<string, unknown>;
};

/** Montant décimal SasPay → unités entières de la devise (RWF : 0 décimale). */
export const decimalToMinor = (v: string | undefined, decimals: number) => {
  if (v == null || !/^\d+(\.\d+)?$/.test(String(v).trim())) return NaN;
  return Math.round(Number(v) * 10 ** decimals);
};
export const minorToDecimal = (minor: number, decimals: number) => (minor / 10 ** decimals).toFixed(2);

export async function createSession(body: {
  amount: string; currency: string; country?: string; customer_email: string; customer_name: string;
  description: string; return_url: string; metadata: Record<string, string>;
}) {
  const r = await call<CheckoutSession>("/checkout-sessions/", { method: "POST", body: JSON.stringify(body) });
  const d = r.json?.data;
  if (!r.ok || !d?.id || typeof d.checkout_url !== "string") {
    throw new Error(`saspay checkout ${r.status}: ${r.json?.error?.code ?? ""} ${r.json?.error?.message ?? "no checkout_url"}`);
  }
  return d;
}

export async function sessionStatus(id: string) {
  const r = await call<SessionStatus>(`/checkout-sessions/${encodeURIComponent(id)}/status/`);
  return r.ok ? r.json!.data! : null;
}

export async function verifyPayment(id: string) {
  const r = await call<Payment>(`/payments/${encodeURIComponent(id)}/verify/`);
  return r.ok ? r.json!.data! : null;
}

/**
 * Signature des webhooks : HMAC-SHA256 (hex minuscule) de `${X-Webhook-Timestamp}.${corps brut}`,
 * clé = SASPAY_WEBHOOK_SECRET ; horodatage refusé au-delà de 5 minutes (anti-rejeu).
 */
export function webhookSignatureValid(rawBody: string, headers: Headers, now = Date.now()) {
  const secret = process.env.SASPAY_WEBHOOK_SECRET;
  const sig = headers.get("x-webhook-signature")?.trim().toLowerCase();
  const ts = headers.get("x-webhook-timestamp")?.trim();
  if (!secret || !sig || !ts || !/^\d{9,11}$/.test(ts)) return false;
  if (Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
