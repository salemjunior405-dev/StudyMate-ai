import { Check, CreditCard, Smartphone } from "lucide-react";
import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { PLAN_LIMITS } from "@/lib/plans";

export default async function PremiumPage() {
  const { plan } = await getSession();
  const { t, locale } = await getDict();
  const fmt = (n: number) => n.toLocaleString(locale);
  const mb = (b: number) => `${b / 1024 / 1024} Mo`;
  const offers = [
    {
      key: "free" as const,
      name: t.prem.free,
      features: [
        `${PLAN_LIMITS.free.aiGenerationsPerMonth} ${t.prem.gens}`,
        `${t.prem.pdf} ${mb(PLAN_LIMITS.free.maxPdfBytes)}`,
        `${fmt(PLAN_LIMITS.free.maxCourseChars)} ${t.prem.chars}`,
        t.prem.history10,
      ],
    },
    {
      key: "premium" as const,
      name: t.prem.premium,
      features: [
        `${PLAN_LIMITS.premium.aiGenerationsPerMonth} ${t.prem.gens}`,
        `${t.prem.pdf} ${mb(PLAN_LIMITS.premium.maxPdfBytes)}`,
        `${fmt(PLAN_LIMITS.premium.maxCourseChars)} ${t.prem.chars}`,
        t.prem.tutorAdv,
        t.prem.fullHistory,
        t.prem.cards,
      ],
    },
  ];
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold">{t.prem.title}</h1>
        <p className="mt-1 text-slate-600">{t.prem.sub}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {offers.map((o) => (
          <div key={o.key} className={`card flex flex-col ${o.key === "premium" ? "ring-2 ring-brand-500" : ""}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{o.name}</h2>
              {plan === o.key && <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700">{t.prem.current}</span>}
            </div>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {o.features.map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />{f}</li>)}
            </ul>
            {o.key === "premium" && plan !== "premium" && (
              <div className="mt-5 space-y-2">
                <button disabled className="btn-primary w-full"><CreditCard className="h-4 w-4" aria-hidden /> {t.prem.card} — {t.prem.pay}</button>
                <button disabled className="btn-secondary w-full"><Smartphone className="h-4 w-4" aria-hidden /> {t.prem.momo} — {t.prem.pay}</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="rounded-xl bg-brand-50 p-4 text-center text-sm text-brand-800">{t.prem.payNote}</p>
    </div>
  );
}
