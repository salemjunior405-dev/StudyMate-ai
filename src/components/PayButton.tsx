"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { ApiError, ErrorBox, postJson, useErr } from "@/components/ui";

/** Bouton de paiement d'UNE offre. Le montant facturé est fixé côté serveur à partir de la période. */
export function PayButton({ period, label, primary }: { period: "monthly" | "annual"; label: string; primary?: boolean }) {
  const { t } = useI18n();
  const toMsg = useErr();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setErr(null);
    try {
      const { url } = await postJson<{ url: string }>("/api/billing/checkout", { period });
      window.location.assign(url);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "payments_not_configured" ? t.prem.payNote : code === "payment_provider" ? t.prem.providerDown : toMsg(e));
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 space-y-2">
      <button className={`${primary ? "btn-primary" : "btn-secondary"} w-full`} disabled={busy} onClick={pay}>
        {busy ? t.prem.redirecting : label}
      </button>
      <ErrorBox message={err} />
    </div>
  );
}
