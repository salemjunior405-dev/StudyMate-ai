import { NextResponse } from "next/server";
import { verifyAndActivate, verifySaspay } from "@/lib/payments";

/** Retour du navigateur après la page de paiement. Les paramètres d'URL ne sont jamais crus : on vérifie auprès du prestataire. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  let result = "canceled";
  const ref = url.searchParams.get("ref"); // SasPay
  const txId = url.searchParams.get("transaction_id"); // Flutterwave
  const txRef = url.searchParams.get("tx_ref") ?? undefined;
  if (ref) result = await verifySaspay(ref);
  else if (txId && txRef) result = await verifyAndActivate(txId, txRef);
  return NextResponse.redirect(new URL(`/premium?payment=${result}`, url.origin), 303);
}
