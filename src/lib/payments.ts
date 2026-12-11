import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import * as saspay from "@/lib/saspay";

/**
 * Paiements Premium. Prestataire : SasPay (Mobile Money / carte, facturé en RWF) si SASPAY_API_KEY est définie,
 * sinon Flutterwave (page de paiement hébergée). PAYMENT_PROVIDER=saspay|flutterwave force le choix.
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
  return new Intl.NumberFormat(locale === "en" ? "en-IE" : locale === "ar" ? "ar-u-nu-latn" : "fr-FR", { style: "currency", currency: c, minimumFractionDigits: d, maximumFractionDigits: d }).format(toMajor(minor, c));
}
/** Moyens proposés : le Mobile Money Rwanda n'existe qu'en RWF ; en euros, carte bancaire. */
export const paymentOptions = (c = CURRENCY) => (c === "RWF" ? "card,mobilemoneyrwanda" : "card");

export type Provider = "saspay" | "flutterwave";
export function paymentProvider(): Provider {
  const forced = process.env.PAYMENT_PROVIDER?.toLowerCase();
  if (forced === "saspay" || forced === "flutterwave") return forced;
  return process.env.SASPAY_API_KEY ? "saspay" : "flutterwave";
}
export const paymentsConfigured = () =>
  paymentProvider() === "saspay" ? saspay.saspayConfigured() : Boolean(process.env.FLW_SECRET_KEY);

/**
 * Montant réellement facturé. SasPay ne gère pas l'euro : au Rwanda on encaisse en RWF (Mobile Money),
 * à un prix fixe équivalent à l'affichage en euros (modifiable : PRICE_MONTHLY_RWF / PRICE_ANNUAL_RWF).
 */
export function chargeFor(period: Period): { currency: string; minor: number } {
  if (paymentProvider() === "saspay") {
    const currency = (process.env.SASPAY_CURRENCY || "RWF").toUpperCase();
    const minor = period === "annual" ? Number(process.env.PRICE_ANNUAL_RWF) || 53000 : Number(process.env.PRICE_MONTHLY_RWF) || 5300;
    return { currency, minor };
  }
  return { currency: CURRENCY, minor: PRICES[period] };
}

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
  if (paymentProvider() === "saspay") return createSaspayCheckout(opts);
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
        title: "ScolarIA Premium",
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

/** Libellés de prix pour l'affichage (grille des offres) + montant réellement facturé s'il diffère. */
export function priceLabels(locale: string) {
  const m = chargeFor("monthly"), a = chargeFor("annual");
  const differs = m.currency !== CURRENCY;
  return {
    chargedMonthly: differs ? formatPrice(m.minor, locale, m.currency) : undefined,
    chargedAnnual: differs ? formatPrice(a.minor, locale, a.currency) : undefined,
    free: formatPrice(0, locale),
    monthly: formatPrice(PRICES.monthly, locale),
    annual: formatPrice(PRICES.annual, locale),
    annualPerMonth: formatPrice(Math.round(PRICES.annual / 12), locale),
    annualSaves: PRICES.annual < PRICES.monthly * 12,
  };
}

/* ------------------------------------------------------------------ SasPay */

async function createSaspayCheckout(opts: { userId: string; email: string; name: string; period: Period; origin: string; locale: string }) {
  const admin = createAdminClient();
  const txRef = `sm_${crypto.randomUUID()}`;
  const { currency, minor } = chargeFor(opts.period);
  const { error } = await admin.from("subscriptions").insert({
    user_id: opts.userId, provider: "saspay", status: "pending", tx_ref: txRef, period: opts.period, amount: minor, currency,
  });
  if (error) throw new Error("subscription insert: " + error.message);
  try {
    const en = opts.locale === "en";
    const session = await saspay.createSession({
      amount: saspay.minorToDecimal(minor, currencyDecimals(currency)),
      currency,
      country: currency === "RWF" ? "RW" : undefined,
      customer_email: opts.email,
      customer_name: opts.name || opts.email.split("@")[0],
      description: opts.period === "annual" ? (en ? "ScolarIA Premium — 1 year" : "ScolarIA Premium — 1 an") : (en ? "ScolarIA Premium — 1 month" : "ScolarIA Premium — 1 mois"),
      return_url: `${opts.origin}/billing/return?ref=${txRef}`,
      metadata: { tx_ref: txRef, user_id: opts.userId, period: opts.period },
    });
    await admin.from("subscriptions").update({ provider_session: session.id }).eq("tx_ref", txRef);
    return { url: session.checkout_url };
  } catch (e) {
    await admin.from("subscriptions").update({ status: "failed" }).eq("tx_ref", txRef);
    throw e;
  }
}

/**
 * Vérifie un abonnement SasPay AUPRÈS DE SASPAY (jamais d'après le navigateur ou le corps du webhook) :
 * session payée → paiement SUCCESS, même devise, montant demandé ≥ prix, rattaché à NOTRE session et à NOTRE référence.
 */
export async function verifySaspay(txRef: string): Promise<VerifyResult> {
  if (!/^sm_[0-9a-f-]{36}$/.test(txRef)) return "failed";
  const admin = createAdminClient();
  const { data: sub } = await admin.from("subscriptions")
    .select("status, amount, currency, provider, provider_session").eq("tx_ref", txRef).maybeSingle();
  if (!sub || sub.provider !== "saspay" || !sub.provider_session) return "failed";
  if (sub.status === "active") return "active";
  if (sub.status === "failed") return "failed";

  const st = await saspay.sessionStatus(sub.provider_session);
  if (!st) return "pending"; // API indisponible : le webhook ou la prochaine visite prendront le relais
  if (st.status === "EXPIRED" || st.status === "CANCELLED") {
    await admin.from("subscriptions").update({ status: "failed" }).eq("tx_ref", txRef).eq("status", "pending");
    return "failed";
  }
  if (!st.transaction_id || (st.status !== "PAID" && st.transaction_status !== "SUCCESS")) return "pending";

  const p = await saspay.verifyPayment(st.transaction_id);
  if (!p) return "pending";
  if (p.status === "FAILED" || p.status === "CANCELLED") return "pending"; // le client peut réessayer sur la même page
  if (p.status !== "SUCCESS") return "pending";
  const requested = saspay.decimalToMinor(p.amounts?.requested ?? p.requested_amount, currencyDecimals(sub.currency));
  const metaRef = p.metadata && typeof p.metadata.tx_ref === "string" ? p.metadata.tx_ref : undefined;
  const sessionOk = !p.checkout_session || p.checkout_session === sub.provider_session;
  if ((p.amounts?.currency ?? p.currency) !== sub.currency || !(requested >= sub.amount) || !sessionOk || (metaRef && metaRef !== txRef)) {
    console.error("[payments] saspay : paiement non conforme", { txRef, currency: p.currency, requested, session: p.checkout_session });
    return "failed";
  }
  const { error } = await admin.rpc("activate_premium", {
    p_tx_ref: txRef, p_provider_ref: String(p.id), p_payment_type: `saspay:${p.network_code ?? p.network ?? ""}`,
  });
  if (error) {
    console.error("[payments] activation", error.message);
    return "pending";
  }
  return "active";
}

/** Rattrapage : à l'affichage de la page Premium, re-vérifie les paiements SasPay récents encore en attente. */
export async function reconcilePending(userId: string): Promise<VerifyResult | null> {
  if (paymentProvider() !== "saspay" || !saspay.saspayConfigured()) return null;
  const since = new Date(Date.now() - 2 * 86400e3).toISOString();
  const { data } = await createAdminClient().from("subscriptions").select("tx_ref")
    .eq("user_id", userId).eq("provider", "saspay").eq("status", "pending").gte("created_at", since)
    .order("created_at", { ascending: false }).limit(3);
  let out: VerifyResult | null = null;
  for (const row of data ?? []) {
    const r = await verifySaspay(row.tx_ref).catch(() => "pending" as const);
    if (r === "active") return "active";
    out ??= r;
  }
  return out;
}
