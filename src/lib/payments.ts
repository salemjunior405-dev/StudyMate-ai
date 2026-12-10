import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Paiements Premium via Flutterwave (page de paiement hébergée : carte bancaire + Mobile Money Rwanda).
 *
 * Règles de sécurité :
 *  - le prix est fixé ici, jamais par le navigateur ;
 *  - Premium n'est activé qu'après vérification du paiement AUPRÈS DE FLUTTERWAVE (API verify),
 *    avec contrôle du statut, de la devise, du montant et de notre référence ;
 *  - le retour navigateur et le webhook appellent la même vérification ; l'activation est idempotente.
 *
 * Variables : FLW_SECRET_KEY (secrète), FLW_WEBHOOK_HASH (secrète, « secret hash » du tableau de bord).
 */
export type Period = "monthly" | "annual";
export const PERIODS: Period[] = ["monthly", "annual"];

/** Devise de facturation (code ISO 4217). Les prix sont en UNITÉS MINEURES (centimes pour l'euro). */
export const CURRENCY = (process.env.PAYMENT_CURRENCY || "EUR").toUpperCase();
const DECIMALS: Record<string, number> = { EUR: 2, USD: 2, GBP: 2, RWF: 0, XOF: 0, XAF: 0 };
export const currencyDecimals = (c = CURRENCY) => DECIMALS[c] ?? 2;
export const PRICES: Record<Period, number> = {
  monthly: Number(process.env.PRICE_MONTHLY_MINOR) || 330, // 3,30 €
  annual: Number(process.env.PRICE_ANNUAL_MINOR) || 3300, // 33 € = 10 mois payés, 2 offerts
};
/** Montant mineur → montant décimal envoyé au prestataire (330 → 3.3). */
export const toMajor = (minor: number, c = CURRENCY) => minor / 10 ** currencyDecimals(c);
export function formatPrice(minor: number, locale: string, c = CURRENCY) {
  const d = currencyDecimals(c);
  return new Intl.NumberFormat(locale === "en" ? "en-IE" : "fr-FR", { style: "currency", currency: c, minimumFractionDigits: d, maximumFractionDigits: d }).format(toMajor(minor, c));
}
/** Moyens proposés : le Mobile Money Rwanda n'existe qu'en RWF ; en euros, carte bancaire. */
export const paymentOptions = (c = CURRENCY) => (c === "RWF" ? "card,mobilemoneyrwanda" : "card");

export const paymentsConfigured = () => Boolean(process.env.FLW_SECRET_KEY);

/** URL de l'API. Surchargeable uniquement hors Vercel (serveur factice des tests automatisés). */
function apiBase() {
  if (process.env.FLW_API_BASE && !process.env.VERCEL) return process.env.FLW_API_BASE.replace(/\/$/, "");
  return "https://api.flutterwave.com/v3";
}

async function flw(path: string, init?: RequestInit) {
  const res = await fetch(apiBase() + path, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

export async function createCheckout(opts: { userId: string; email: string; name: string; period: Period; origin: string; locale: string }) {
  const admin = createAdminClient();
  const txRef = `sm_${crypto.randomUUID()}`;
  const amount = PRICES[opts.period];
  const { error } = await admin.from("subscriptions").insert({
    user_id: opts.userId, provider: "flutterwave", status: "pending", tx_ref: txRef, period: opts.period, amount, currency: CURRENCY,
  });
  if (error) throw new Error("subscription insert: " + error.message);

  const r = await flw("/payments", {
    method: "POST",
    body: JSON.stringify({
      tx_ref: txRef,
      amount: toMajor(amount),
      currency: CURRENCY,
      redirect_url: `${opts.origin}/billing/return`,
      payment_options: paymentOptions(),
      customer: { email: opts.email, name: opts.name || opts.email },
      customizations: {
        title: "StudyMate AI Premium",
        description: opts.period === "annual" ? (opts.locale === "en" ? "Premium — 1 year" : "Premium — 1 an") : (opts.locale === "en" ? "Premium — 1 month" : "Premium — 1 mois"),
      },
      meta: { user_id: opts.userId, period: opts.period },
    }),
  });
  const link = r.json?.data?.link;
  if (!r.ok || typeof link !== "string") {
    await admin.from("subscriptions").update({ status: "failed" }).eq("tx_ref", txRef);
    throw new Error(`flutterwave checkout ${r.status}: ${r.json?.message ?? "no link"}`);
  }
  return { url: link };
}

export type VerifyResult = "active" | "pending" | "failed";

/**
 * Vérifie une transaction auprès de Flutterwave puis active Premium si tout correspond.
 * `expectedTxRef` (retour navigateur) empêche d'utiliser le paiement de quelqu'un d'autre avec une autre référence.
 */
export async function verifyAndActivate(transactionId: string, expectedTxRef?: string): Promise<VerifyResult> {
  if (!/^\d{1,20}$/.test(transactionId)) return "failed";
  const r = await flw(`/transactions/${transactionId}/verify`);
  const d = r.json?.data;
  if (!r.ok || !d) return "pending"; // API indisponible : le webhook prendra le relais
  const txRef = String(d.tx_ref ?? "");
  if (expectedTxRef && txRef !== expectedTxRef) return "failed";

  const admin = createAdminClient();
  const { data: sub } = await admin.from("subscriptions").select("status, amount, currency").eq("tx_ref", txRef).maybeSingle();
  if (!sub) return "failed";
  if (sub.status === "active") return "active";

  if (d.status === "failed") {
    await admin.from("subscriptions").update({ status: "failed" }).eq("tx_ref", txRef).eq("status", "pending");
    return "failed";
  }
  if (d.status !== "successful") return "pending";
  // sub.amount est en unités mineures ; Flutterwave renvoie un montant décimal
  const paidMinor = Math.round(Number(d.amount) * 10 ** currencyDecimals(sub.currency));
  if (d.currency !== sub.currency || !(paidMinor >= sub.amount)) {
    console.error("[payments] montant ou devise incorrects", { txRef, amount: d.amount, currency: d.currency });
    return "failed";
  }
  const { error } = await admin.rpc("activate_premium", { p_tx_ref: txRef, p_provider_ref: String(d.id), p_payment_type: String(d.payment_type ?? "") });
  if (error) {
    console.error("[payments] activation", error.message);
    return "pending";
  }
  return "active";
}

/** Le webhook Flutterwave envoie le « secret hash » configuré dans l'en-tête verif-hash. */
export function webhookAuthentic(headers: Headers) {
  const expected = process.env.FLW_WEBHOOK_HASH;
  const got = headers.get("verif-hash");
  if (!expected || !got) return false;
  const a = Buffer.from(expected), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Libellés de prix pour l'affichage (grille des offres). */
export function priceLabels(locale: string) {
  return {
    free: formatPrice(0, locale),
    monthly: formatPrice(PRICES.monthly, locale),
    annual: formatPrice(PRICES.annual, locale),
    annualPerMonth: formatPrice(Math.round(PRICES.annual / 12), locale),
    annualSaves: PRICES.annual < PRICES.monthly * 12,
  };
}
