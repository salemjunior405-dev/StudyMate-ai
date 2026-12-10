import { NextResponse } from "next/server";
import { verifySaspay } from "@/lib/payments";
import { saspayConfigured, webhookSignatureValid } from "@/lib/saspay";

/**
 * Webhook SasPay (tableau de bord SasPay → Webhooks : https://<site>/api/billing/saspay).
 *
 * Le corps du webhook n'est JAMAIS cru : il sert seulement à savoir quel abonnement re-vérifier auprès de SasPay.
 *  - SASPAY_WEBHOOK_SECRET définie : signature HMAC + horodatage obligatoires (sinon 401).
 *  - pas encore définie (SasPay n'affiche le secret qu'APRÈS la création du webhook, et envoie un test) :
 *    on répond 200 pour que la création réussisse ; l'activation reste soumise à la vérification auprès de SasPay.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const hasSecret = Boolean(process.env.SASPAY_WEBHOOK_SECRET);
  if (hasSecret && !webhookSignatureValid(raw, req.headers)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: { event?: string; data?: { metadata?: { tx_ref?: unknown } } } | null = null;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: true }); }
  const txRef = body?.data?.metadata?.tx_ref;
  if (!body?.event?.startsWith("transaction.") || typeof txRef !== "string" || !saspayConfigured()) return NextResponse.json({ ok: true });
  const result = await verifySaspay(txRef);
  // 500 si SasPay annonce un succès que l'on n'a pas encore pu confirmer : il renverra l'événement.
  const retry = hasSecret && result === "pending" && body.event === "transaction.success";
  return NextResponse.json({ result }, { status: retry ? 500 : 200 });
}

/** Certains tableaux de bord testent l'adresse par un GET : elle doit répondre. */
export async function GET() {
  return NextResponse.json({ ok: true, service: "saspay-webhook" });
}
