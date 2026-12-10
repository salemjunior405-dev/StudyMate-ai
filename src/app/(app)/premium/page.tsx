import { Check } from "lucide-react";
import { PayButtons } from "@/components/PayButtons";
import { CURRENCY, paymentsConfigured, PRICES } from "@/lib/payments";
import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { PLAN_LIMITS } from "@/lib/plans";

export default async function PremiumPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { plan, profile } = await getSession();
  const { payment } = await searchParams;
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
  const banners: Record<string, { text: string; cls: string }> = {
    active: { text: t.prem.paidOk, cls: "bg-green-50 text-green-800" },
    pending: { text: t.prem.paidPending, cls: "bg-amber-50 text-amber-800" },
    failed: { text: t.prem.paidFailed, cls: "bg-red-50 text-red-800" },
    canceled: { text: t.prem.paidCanceled, cls: "bg-slate-100 text-slate-700" },
  };
  const banner = payment ? banners[payment] : undefined;
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold">{t.prem.title}</h1>
        <p className="mt-1 text-slate-600">{t.prem.sub}</p>
      </div>
      {banner && <p role="status" className={`rounded-xl p-4 text-center text-sm font-medium ${banner.cls}`}>{banner.text}</p>}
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
            {o.key === "premium" && plan === "premium" && profile?.plan_expires_at && (
              <p className="mt-4 text-sm text-slate-700" data-testid="premium-until">
                {t.prem.until} <strong>{new Date(profile.plan_expires_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</strong>
              </p>
            )}
            {o.key === "premium" && <PayButtons prices={PRICES} currency={CURRENCY} isPremium={plan === "premium"} />}
          </div>
        ))}
      </div>
      {!paymentsConfigured() && <p className="rounded-xl bg-brand-50 p-4 text-center text-sm text-brand-800">{t.prem.payNote}</p>}
    </div>
  );
}
