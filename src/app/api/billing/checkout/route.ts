import { NextResponse } from "next/server";
import { apiError, requireUser } from "@/lib/api";
import { createCheckout, paymentsConfigured, PERIODS, type Period } from "@/lib/payments";

/** Crée la page de paiement Flutterwave (prix fixé côté serveur). 501 si aucun compte n'est configuré. */
export async function POST(req: Request) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  if (!paymentsConfigured()) return NextResponse.json({ error: "payments_not_configured" }, { status: 501 });
  const body = await req.json().catch(() => null);
  const period = body?.period as Period;
  if (!PERIODS.includes(period)) return apiError("badRequest", 400);
  const { data: { user } } = await ctx.supabase.auth.getUser();
  if (!user?.email) return apiError("unauthorized", 401);
  const { data: profile } = await ctx.supabase.from("profiles").select("full_name").eq("id", ctx.userId).single();
  try {
    const out = await createCheckout({
      userId: ctx.userId, email: user.email, name: profile?.full_name ?? "", period,
      origin: new URL(req.url).origin, locale: ctx.locale,
    });
    return NextResponse.json(out);
  } catch (e) {
    console.error("[billing] checkout", e);
    return NextResponse.json({ error: "payment_provider" }, { status: 502 });
  }
}
