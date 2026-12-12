"use client";
import { useEffect } from "react";
import Link from "next/link";
import { reportError } from "@/lib/report-error";
import { useI18n } from "@/lib/i18n/client";

/** Erreur dans une page : message clair et bouton pour réessayer, au lieu de l'écran d'erreur technique. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => reportError(error.message || String(error), error.digest), [error]);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center" data-testid="page-error">
      <p className="text-xl font-extrabold">{t.err.pageTitle}</p>
      <p className="max-w-sm text-slate-600">{t.err.pageText}</p>
      <div className="flex gap-2">
        <button className="btn-primary" onClick={() => { reset(); location.reload(); }}>{t.err.retry}</button>
        <Link href="/" className="btn bg-white ring-1 ring-slate-200">{t.err.home}</Link>
      </div>
    </div>
  );
}
