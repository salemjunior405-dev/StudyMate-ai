"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox } from "@/components/ui";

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
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-white px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-xl font-bold text-brand-700">
          <GraduationCap className="h-7 w-7" aria-hidden /> StudyMate AI
        </Link>
        <form onSubmit={submit} className="card space-y-4">
          <h1 className="text-xl font-bold">{t.auth.forgotTitle}</h1>
          {sent ? (
            <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">{t.auth.linkSent}</p>
          ) : (
            <>
              <p className="text-sm text-slate-600">{t.auth.forgotHelp}</p>
              <div>
                <label className="label" htmlFor="email">{t.auth.email}</label>
                <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
              <ErrorBox message={error} />
              <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? t.common.loading : t.auth.sendLink}</button>
            </>
          )}
          <p className="text-center text-sm"><Link href="/login" className="font-semibold text-brand-700">{t.auth.backToLogin}</Link></p>
        </form>
      </div>
    </div>
  );
}
