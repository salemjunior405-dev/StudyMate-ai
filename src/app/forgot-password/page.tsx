"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox } from "@/components/ui";
import { AuthShell } from "@/components/AuthShell";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("expired")) setError(t.auth.linkExpired);
  }, [t]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      // Même message que l'adresse existe ou non : on ne révèle pas qui est inscrit.
      if (error && error.status === 429) setError(t.err.rateLimited);
      else setSent(true);
    } catch {
      setError(t.err.network);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t.auth.forgotTitle} subtitle={sent ? undefined : t.auth.forgotHelp}>
      <form onSubmit={submit} className="space-y-5">
          {sent ? (
            <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">{t.auth.linkSent}</p>
          ) : (
            <>
              
              <div>
                <label className="label" htmlFor="email">{t.auth.email}</label>
                <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
              <ErrorBox message={error} />
              <button type="submit" disabled={busy} className="btn-primary w-full py-3.5 text-base">{busy ? t.common.loading : t.auth.sendLink}</button>
            </>
          )}
          <p className="text-center text-sm"><Link href="/login" className="font-semibold text-brand-700">{t.auth.backToLogin}</Link></p>
        </form>
    </AuthShell>
  );
}
