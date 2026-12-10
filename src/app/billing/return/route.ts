import { NextResponse } from "next/server";
import { verifyAndActivate } from "@/lib/payments";

/** Retour du navigateur après la page de paiement. Les paramètres d'URL ne sont jamais crus : on vérifie auprès de Flutterwave. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const txId = url.searchParams.get("transaction_id");
  const txRef = url.searchParams.get("tx_ref") ?? undefined;
  let result = "canceled";
  if (txId && txRef) result = await verifyAndActivate(txId, txRef);
  return NextResponse.redirect(new URL(`/premium?payment=${result}`, url.origin), 303);
}
