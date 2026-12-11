import { Check, Sparkles } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import { PLAN_LIMITS, type Plan } from "@/lib/plans";

type Feature = { text: string; exclusive?: boolean };

export function voiceDuration(t: Dict, seconds: number) {
  if (seconds < 600 && seconds % 60 !== 0) {
    const m = Math.floor(seconds / 60), sec = seconds % 60;
    return m ? `${m} ${t.plans.minutes} ${sec} s` : `${sec} s`;
  }
  const min = Math.round(seconds / 60);
  return min >= 120 ? `${Math.round(min / 60)} ${t.plans.hours}` : `${min} ${t.plans.minutes}`;
}

export function planFeatures(t: Dict, plan: Plan, locale: string): Feature[] {
  const L = PLAN_LIMITS[plan];
  const n = (x: number) => x.toLocaleString(locale);
  const mb = (b: number) => `${b / 1024 / 1024} Mo`;
  const annual = plan === "premium_annual";
  return [
    { text: `${n(L.aiGenerationsPerMonth)} ${t.plans.gens}`, exclusive: annual },
    { text: `${voiceDuration(t, L.voiceSecondsPerMonth)} ${t.plans.voice}`, exclusive: annual },
    { text: `${n(L.maxCourseChars)} ${t.plans.chars}`, exclusive: annual },
    { text: `${n(L.flashcardsPerDeck)} ${t.plans.cards}`, exclusive: annual },
    { text: `${t.plans.pdf} ${mb(L.maxPdfBytes)}` },
    { text: plan === "free" ? t.plans.tutorBasic : `${t.plans.tutor} ${L.tutorHistoryMessages} ${t.plans.messages}`, exclusive: annual },
    { text: plan === "free" ? t.plans.history10 : t.plans.historyAll },
  ];
}

/**
 * Trois offres côte à côte. `action(plan)` fournit le bouton (inscription sur l'accueil, paiement sur la page Premium).
 */
export type PriceLabels = { free: string; monthly: string; annual: string; annualPerMonth: string; annualSaves: boolean; chargedMonthly?: string; chargedAnnual?: string };

export function PricingGrid({ t, locale, prices, action, current }: {
  t: Dict; locale: string; prices: PriceLabels;
  action: (plan: Plan) => React.ReactNode; current?: Plan;
}) {
  const cards: { plan: Plan; name: string; tag: string; price: React.ReactNode; sub?: React.ReactNode; highlight?: boolean }[] = [
    { plan: "free", name: t.plans.free, tag: t.plans.freeTag, price: prices.free, sub: t.plans.free0 },
    {
      plan: "premium", name: t.plans.monthly, tag: t.plans.monthlyTag,
      price: prices.monthly,
      sub: (
        <>
          {t.plans.perMonth}
          {prices.chargedMonthly && <span className="mt-1 block" data-testid="charged-monthly">{t.plans.charged} {prices.chargedMonthly}</span>}
        </>
      ),
    },
    {
      plan: "premium_annual", name: t.plans.annual, tag: t.plans.annualTag, highlight: true,
      price: prices.annual,
      sub: (
        <>
          {t.plans.perYear} · {t.plans.soit} {prices.annualPerMonth} {t.plans.perMonth}
          {prices.annualSaves && <span className="ms-1 font-bold text-amber-300">· {t.plans.save}</span>}
          {prices.chargedAnnual && <span className="mt-1 block" data-testid="charged-annual">{t.plans.charged} {prices.chargedAnnual}</span>}
        </>
      ),
    },
  ];
  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-3">
      {cards.map((c) => (
        <section
          key={c.plan}
          data-testid={`offer-${c.plan}`}
          aria-labelledby={`plan-${c.plan}`}
          className={`relative flex flex-col rounded-3xl p-6 sm:p-7 ${
            c.highlight
              ? "bg-gradient-to-b from-brand-700 to-brand-900 text-white shadow-lift ring-1 ring-brand-700"
              : "bg-white shadow-soft ring-1 ring-slate-200"
          }`}
        >
          {c.highlight && (
            <span className="absolute -top-3.5 start-6 inline-flex items-center gap-1 rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-amber-950 shadow-sm">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> {t.plans.best}
            </span>
          )}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 id={`plan-${c.plan}`} className="text-lg font-bold">{c.name}</h3>
              <p className={`text-sm ${c.highlight ? "text-brand-100" : "text-slate-500"}`}>{c.tag}</p>
            </div>
            {current === c.plan && (
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${c.highlight ? "bg-white/15 text-white" : "bg-brand-50 text-brand-700"}`}>
                {t.prem.current}
              </span>
            )}
          </div>
          <p className="mt-5 text-4xl font-extrabold tracking-tight">{c.price}</p>
          <p className={`mt-1 min-h-10 text-sm ${c.highlight ? "text-brand-100" : "text-slate-500"}`}>{c.sub}</p>
          {c.highlight && (
            <p className="mt-5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> {t.plans.onlyAnnual}
            </p>
          )}
          <ul className={`${c.highlight ? "mt-3" : "mt-5"} flex-1 space-y-3 text-sm`}>
            {planFeatures(t, c.plan, locale).map((f) => (
              <li key={f.text} className="flex gap-2.5">
                <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${f.exclusive ? "bg-amber-300 text-amber-950" : c.highlight ? "bg-white/15 text-white" : "bg-brand-50 text-brand-600"}`}>
                  {f.exclusive ? <Sparkles className="h-3 w-3" aria-label={t.plans.onlyAnnual} /> : <Check className="h-3.5 w-3.5" aria-hidden />}
                </span>
                <span className={f.exclusive ? "font-semibold" : ""}>{f.text}</span>
              </li>
            ))}
          </ul>
          <div className="mt-7">{action(c.plan)}</div>
        </section>
      ))}
    </div>
  );
}
