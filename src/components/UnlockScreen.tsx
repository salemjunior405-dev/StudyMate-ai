"use client";
import { useState } from "react";
import { Fingerprint, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/brand/Logo";
import { lockCeremony } from "@/components/AppLockSettings";

/** Écran de verrouillage : empreinte / visage / code du téléphone, ou reconnexion par mot de passe. */
export function UnlockScreen({ next }: { next: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unlock() {
    setBusy(true);
    setError(null);
    try {
      await lockCeremony("unlock");
      window.location.replace(next);
    } catch (e) {
      const name = (e as Error).name;
      setError(name === "NotAllowedError" || name === "AbortError" ? t.lock.cancelled : t.lock.error);
      setBusy(false);
    }
  }
  async function usePassword() {
    await createClient().auth.signOut();
    window.location.replace(`/login?next=${encodeURIComponent(next)}`);
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-brand-50 to-white px-6 text-center">
      <Logo />
      <span className="mt-10 inline-flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-600 text-white shadow-lift"><Lock className="h-8 w-8" aria-hidden /></span>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight">{t.lock.lockedTitle}</h1>
      <p className="mt-2 max-w-sm text-slate-600">{t.lock.lockedText}</p>
      <button type="button" onClick={unlock} disabled={busy} className="btn-primary mt-8 w-full max-w-xs py-3.5 text-base" data-testid="unlock">
        <Fingerprint className="h-5 w-5" aria-hidden /> {t.lock.unlock}
      </button>
      {error && <p role="alert" className="mt-4 max-w-xs rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="button" onClick={usePassword} className="mt-6 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline">{t.lock.usePassword}</button>
    </main>
  );
}
