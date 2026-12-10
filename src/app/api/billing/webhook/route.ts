import { NextResponse } from "next/server";
import { verifyAndActivate, webhookAuthentic } from "@/lib/payments";

/** Webhook Flutterwave. Authentifié par verif-hash, puis le paiement est re-vérifié auprès de Flutterwave. */
export async function POST(req: Request) {
  if (!webhookAuthentic(req.headers)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const id = body?.data?.id ?? body?.id;
  if (id == null) return NextResponse.json({ ok: true });
  const result = await verifyAndActivate(String(id));
  // 500 si l'activation n'a pas pu être confirmée : Flutterwave renverra le webhook plus tard.
  return NextResponse.json({ result }, { status: result === "pending" ? 500 : 200 });
}
