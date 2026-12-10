"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox } from "@/components/ui";
import { PasswordInput } from "@/components/PasswordInput";
import { AuthShell } from "@/components/AuthShell";

/** Atteinte via le lien de l'e-mail : la session de récupération est ouverte par /auth/callback. */
export default function ResetPasswordPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) return setError(t.auth.weak);
    if (pw !== pw2) return setError(t.auth.mismatch);
    setBusy(true);
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) {
        setError(error.code === "same_password" ? t.auth.samePassword : error.code === "weak_password" ? t.auth.weak : t.auth.linkExpired);
        return;
      }
      // On déconnecte pour que l'étudiant vérifie son nouveau mot de passe.
      await supabase.auth.signOut();
      router.push("/login?reset=1");
    } catch {
      setError(t.err.network);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t.auth.forgotTitle} subtitle={undefined}>
      <form onSubmit={submit} className="space-y-5">
          <div>
            <label className="label" htmlFor="pw">{t.auth.newPassword}</label>
            <PasswordInput id="pw" value={pw} onChange={setPw} autoComplete="new-password" />
            <p className="mt-1 text-xs text-slate-500">{t.auth.passwordHint}</p>
          </div>
          <div>
            <label className="label" htmlFor="pw2">{t.auth.confirmPassword}</label>
            <PasswordInput id="pw2" value={pw2} onChange={setPw2} autoComplete="new-password" />
          </div>
          <ErrorBox message={error} />
          <button type="submit" disabled={busy} className="btn-primary w-full py-3.5 text-base">{busy ? t.common.loading : t.auth.savePassword}</button>
        </form>
    </AuthShell>
  );
}
