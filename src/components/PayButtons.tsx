"use client";
import { useState } from "react";
import { CalendarDays, CalendarRange } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { ApiError, ErrorBox, postJson, useErr } from "@/components/ui";

type Period = "monthly" | "annual";

/** Boutons de paiement mensuel / annuel. Le prix affiché vient du serveur ; le prix facturé aussi. */
export function PayButtons({ prices, currency, isPremium }: { prices: Record<Period, number>; currency: string; isPremium: boolean }) {
  const { t, locale } = useI18n();
  const toMsg = useErr();
  const [busy, setBusy] = useState<Period | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fmt = (n: number) => `${n.toLocaleString(locale)} ${currency}`;

  async function pay(period: Period) {
    setBusy(period);
    setErr(null);
    try {
      const { url } = await postJson<{ url: string }>("/api/billing/checkout", { period });
      window.location.assign(url);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "payments_not_configured" ? t.prem.payNote : code === "payment_provider" ? t.prem.providerDown : toMsg(e));
      setBusy(null);
    }
  }

  return (
    <div className="mt-5 space-y-3">
      {isPremium && <p className="text-sm font-semibold text-brand-700">{t.prem.renew}</p>}
      <button className="btn-primary w-full justify-between" disabled={busy !== null} onClick={() => pay("monthly")}>
        <span className="flex items-center gap-2"><CalendarDays className="h-4 w-4" aria-hidden />{t.prem.payMonthly}</span>
        <span>{fmt(prices.monthly)} {t.prem.perMonth}</span>
      </button>
      <button className="btn-secondary w-full justify-between" disabled={busy !== null} onClick={() => pay("annual")}>
        <span className="flex items-center gap-2"><CalendarRange className="h-4 w-4" aria-hidden />{t.prem.payAnnual}</span>
        <span>{fmt(prices.annual)} {t.prem.perYear}</span>
      </button>
      {prices.annual < prices.monthly * 12 && <p className="text-center text-xs font-semibold text-green-700">{t.prem.payAnnual} : {t.prem.save}</p>}
      {busy && <p className="text-center text-sm text-slate-600" role="status">{t.prem.redirecting}</p>}
      <ErrorBox message={err} />
      <p className="text-xs text-slate-500">{t.prem.methods}</p>
    </div>
  );
}
