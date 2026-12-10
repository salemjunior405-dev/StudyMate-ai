import { NextResponse } from "next/server";
import { verifySaspay } from "@/lib/payments";
import { webhookSignatureValid } from "@/lib/saspay";

/**
 * Webhook SasPay (à déclarer dans le tableau de bord SasPay → Webhooks : https://<site>/api/billing/saspay).
 * 1. signature HMAC + horodatage vérifiés sur le corps BRUT ; 2. le paiement est re-vérifié auprès de SasPay.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!webhookSignatureValid(raw, req.headers)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: { event?: string; data?: { metadata?: { tx_ref?: unknown } } } | null = null;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: true }); }
  const txRef = body?.data?.metadata?.tx_ref;
  if (!body?.event?.startsWith("transaction.") || typeof txRef !== "string") return NextResponse.json({ ok: true });
  const result = await verifySaspay(txRef);
  // 500 si l'activation n'a pas pu être confirmée alors que SasPay annonce un succès : il renverra l'événement.
  const retry = result === "pending" && body.event === "transaction.success";
  return NextResponse.json({ result }, { status: retry ? 500 : 200 });
}
