import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { providers, type PaymentMethod } from "@/lib/payments";

/** Point d'entrée du paiement. Renvoie 501 tant qu'aucun fournisseur n'est configuré : aucun paiement simulé. */
export async function POST(req: Request) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  const body = await req.json().catch(() => null);
  const method = body?.method as PaymentMethod;
  const provider = providers[method];
  if (!provider) return NextResponse.json({ error: "payments_not_configured" }, { status: 501 });
  const out = await provider.createCheckout({ userId: ctx.userId, method, priceId: String(body?.priceId ?? "premium_monthly"), phoneNumber: body?.phoneNumber });
  return NextResponse.json(out);
}
