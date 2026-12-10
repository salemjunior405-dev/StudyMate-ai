import { PayButton } from "@/components/PayButton";
import { PricingGrid } from "@/components/PricingGrid";
import { chargeFor, formatPrice, priceLabels, reconcilePending } from "@/lib/payments";
import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";

export default async function PremiumPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment: fromUrl } = await searchParams;
  // paiement SasPay terminé sans retour sur le site (page de reçu fermée) : on le rattrape ici
  const first = await getSession();
  const reconciled = await reconcilePending(first.user.id).catch(() => null);
  const { plan, profile } = reconciled === "active" ? await getSession() : first;
  const payment = reconciled === "active" ? "active" : fromUrl ?? (reconciled === "pending" ? "pending" : undefined);
  const { t, locale } = await getDict();
  const money = (p: "monthly" | "annual") => { const c = chargeFor(p); return formatPrice(c.minor, locale, c.currency); };
  const isPremium = plan !== "free";
  const banners: Record<string, { text: string; cls: string }> = {
    active: { text: t.prem.paidOk, cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
    pending: { text: t.prem.paidPending, cls: "bg-amber-50 text-amber-800 ring-amber-200" },
    failed: { text: t.prem.paidFailed, cls: "bg-red-50 text-red-800 ring-red-200" },
    canceled: { text: t.prem.paidCanceled, cls: "bg-slate-100 text-slate-700 ring-slate-200" },
  };
  const banner = payment ? banners[payment] : undefined;

  return (
    <div className="space-y-8">
      <div className="text-center">
        <p className="eyebrow">{t.home.priceEyebrow}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{t.prem.title}</h1>
        <p className="mx-auto mt-2 max-w-xl text-lg text-slate-600">{t.prem.sub}</p>
      </div>
      {banner && <p role="status" className={`rounded-2xl p-4 text-center font-medium ring-1 ${banner.cls}`}>{banner.text}</p>}
      {isPremium && profile?.plan_expires_at && (
        <p className="rounded-2xl bg-amber-50 p-4 text-center text-amber-900 ring-1 ring-amber-200" data-testid="premium-until">
          {t.prem.until} <strong>{new Date(profile.plan_expires_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</strong>
        </p>
      )}
      <div className="pt-3">
        <PricingGrid
          t={t} locale={locale} prices={priceLabels(locale)} current={plan}
          action={(p) =>
            p === "free" ? null : p === "premium" ? (
              <PayButton period="monthly" label={isPremium ? t.prem.extendMonthly : `${t.prem.payMonthly} — ${money("monthly")}`} />
            ) : (
              <PayButton period="annual" light label={isPremium ? t.prem.extendAnnual : `${t.prem.payAnnual} — ${money("annual")}`} />
            )
          }
        />
      </div>
    </div>
  );
}
