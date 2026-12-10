import { Check } from "lucide-react";
import { PayButton } from "@/components/PayButton";
import { CURRENCY, paymentsConfigured, PRICES } from "@/lib/payments";
import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { PLAN_LIMITS } from "@/lib/plans";

export default async function PremiumPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { plan, profile } = await getSession();
  const { payment } = await searchParams;
  const { t, locale } = await getDict();
  const fmt = (n: number) => n.toLocaleString(locale);
  const money = (n: number) => `${fmt(n)} ${CURRENCY}`;
  const mb = (b: number) => `${b / 1024 / 1024} Mo`;
  const isPremium = plan === "premium";

  const freeFeatures = [
    `${PLAN_LIMITS.free.aiGenerationsPerMonth} ${t.prem.gens}`,
    `${t.prem.pdf} ${mb(PLAN_LIMITS.free.maxPdfBytes)}`,
    `${fmt(PLAN_LIMITS.free.maxCourseChars)} ${t.prem.chars}`,
    t.prem.history10,
  ];
  const premiumFeatures = [
    `${PLAN_LIMITS.premium.aiGenerationsPerMonth} ${t.prem.gens}`,
    `${t.prem.pdf} ${mb(PLAN_LIMITS.premium.maxPdfBytes)}`,
    `${fmt(PLAN_LIMITS.premium.maxCourseChars)} ${t.prem.chars}`,
    t.prem.tutorAdv,
    t.prem.fullHistory,
    t.prem.cards,
  ];
  const banners: Record<string, { text: string; cls: string }> = {
    active: { text: t.prem.paidOk, cls: "bg-green-50 text-green-800" },
    pending: { text: t.prem.paidPending, cls: "bg-amber-50 text-amber-800" },
    failed: { text: t.prem.paidFailed, cls: "bg-red-50 text-red-800" },
    canceled: { text: t.prem.paidCanceled, cls: "bg-slate-100 text-slate-700" },
  };
  const banner = payment ? banners[payment] : undefined;
  const Features = ({ items }: { items: string[] }) => (
    <ul className="mt-4 flex-1 space-y-2 text-sm">
      {items.map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />{f}</li>)}
    </ul>
  );
  const Current = () => <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700">{t.prem.current}</span>;

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold">{t.prem.title}</h1>
        <p className="mt-1 text-slate-600">{t.prem.sub}</p>
      </div>
      {banner && <p role="status" className={`rounded-xl p-4 text-center text-sm font-medium ${banner.cls}`}>{banner.text}</p>}
      {isPremium && profile?.plan_expires_at && (
        <p className="rounded-xl bg-green-50 p-4 text-center text-sm text-green-800" data-testid="premium-until">
          {t.prem.until} <strong>{new Date(profile.plan_expires_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</strong>
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="card flex flex-col" aria-labelledby="offer-free">
          <div className="flex items-center justify-between gap-2">
            <h2 id="offer-free" className="text-xl font-bold">{t.prem.free}</h2>
            {!isPremium && <Current />}
          </div>
          <p className="mt-2 text-3xl font-extrabold">0 {CURRENCY}</p>
          <Features items={freeFeatures} />
        </section>

        <section className="card flex flex-col" aria-labelledby="offer-monthly" data-testid="offer-monthly">
          <h2 id="offer-monthly" className="text-xl font-bold">{t.prem.monthlyName}</h2>
          <p className="mt-2"><span className="text-3xl font-extrabold">{money(PRICES.monthly)}</span> <span className="text-slate-500">{t.prem.perMonth}</span></p>
          <p className="mt-1 text-sm text-slate-600">{t.prem.monthlyDesc}</p>
          <p className="mt-4 text-sm font-semibold">{t.prem.allPremium}</p>
          <Features items={premiumFeatures} />
          <PayButton period="monthly" label={isPremium ? t.prem.extendMonthly : `${t.prem.payMonthly} — ${money(PRICES.monthly)}`} />
        </section>

        <section className="card relative flex flex-col ring-2 ring-brand-500" aria-labelledby="offer-annual" data-testid="offer-annual">
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">{t.prem.best}</span>
          <h2 id="offer-annual" className="text-xl font-bold">{t.prem.annualName}</h2>
          <p className="mt-2"><span className="text-3xl font-extrabold">{money(PRICES.annual)}</span> <span className="text-slate-500">{t.prem.perYear}</span></p>
          <p className="mt-1 text-sm text-slate-600">
            {t.prem.annualDesc} {t.prem.equiv} {money(Math.round(PRICES.annual / 12))} {t.prem.perMonth}
            {PRICES.annual < PRICES.monthly * 12 && <strong className="text-green-700"> · {t.prem.save}</strong>}
          </p>
          <p className="mt-4 text-sm font-semibold">{t.prem.allPremium}</p>
          <Features items={premiumFeatures} />
          <PayButton period="annual" primary label={isPremium ? t.prem.extendAnnual : `${t.prem.payAnnual} — ${money(PRICES.annual)}`} />
        </section>
      </div>
      <p className="text-center text-xs text-slate-500">{t.prem.methods}</p>
      {!paymentsConfigured() && <p className="rounded-xl bg-brand-50 p-4 text-center text-sm text-brand-800">{t.prem.payNote}</p>}
    </div>
  );
}
