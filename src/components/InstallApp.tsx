"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Download, MoreVertical, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

type Guide = "inapp";

/** Application Android (APK signé, qui ouvre ScolarIA en plein écran). */
export const APK_URL = "/download/ScolarIA.apk";
/** Domaine sans « liens d'application » (voir mise à jour depuis l'appli 2.0). */
const APK_HOST = "studymate-rw.vercel.app";

function detect(): { ios: boolean; inApp: boolean } {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // navigateurs intégrés aux applis (WhatsApp, Facebook, Instagram, Snapchat, TikTok…) : pas d'installation possible
  const inApp = /; wv\)|FBAN|FBAV|Instagram|Snapchat|musical_ly|TikTok|Line\/|WhatsApp|GSA\//i.test(ua);
  return { ios, inApp };
}

/** Bouton « Télécharger » : application Android (APK). Masqué sur iPhone/iPad, où un APK ne s'installe pas. */
export function InstallApp({ variant = "light", card, heading, headingClass }: { variant?: "light" | "dark"; card?: { title: string; text: string }; heading?: string; headingClass?: string }) {
  const { t } = useI18n();
  const [installed, setInstalled] = useState(false);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [done, setDone] = useState(false);
  const [oldApp, setOldApp] = useState(false);
  const [manual, setManual] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      /ScolarIAApp\//.test(navigator.userAgent); // déjà dans l'application Android

    setInstalled(standalone || detect().ios);
    // application Android 2.0 : ne sait pas télécharger de fichiers → invitation à mettre à jour
    setOldApp(/ScolarIAApp\/2(?![.\d])/.test(navigator.userAgent));
    const ok = () => setDone(true);
    window.addEventListener("sm-installed", ok);
    return () => window.removeEventListener("sm-installed", ok);
  }, []);

  if (oldApp && card) {
    // L'appli 2.0 ne télécharge rien elle-même : le lien ouvre le téléchargement dans Chrome.
    // Adresse d'un ancien domaine du site : scolaria-rw.vercel.app est réservée à l'appli (liens d'application),
    // Android renverrait le lien vers l'appli au lieu de laisser Chrome télécharger.
    const viaChrome = `googlechrome://navigate?url=${encodeURIComponent(`https://${APK_HOST}${APK_URL}`)}`;
    const short = `${location.host}/apk`;
    const tryChrome = () => {
      // Chrome ne s'est pas ouvert (page toujours affichée) : marche à suivre manuelle
      const timer = setTimeout(() => { if (document.visibilityState === "visible") setManual(true); }, 2000);
      document.addEventListener("visibilitychange", () => clearTimeout(timer), { once: true });
    };
    return (
      <section className="card flex flex-col gap-3 bg-brand-50 ring-brand-200 sm:flex-row sm:items-center sm:justify-between" data-testid="app-update">
        <div>
          <h2 className="font-bold text-brand-900">{t.install.updateTitle}</h2>
          <p className="mt-1 text-sm text-brand-800">{t.install.updateText}</p>
        </div>
        <a href={viaChrome} onClick={tryChrome} className="btn-primary shrink-0 px-5" data-testid="app-update-btn"><Download className="h-5 w-5" aria-hidden /> {t.install.update}</a>
        {manual && (
          <div role="dialog" aria-modal="true" aria-labelledby="manual-title" className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-3 sm:items-center" onClick={() => setManual(false)} data-testid="app-update-manual">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-lift" onClick={(e) => e.stopPropagation()}>
              <h2 id="manual-title" className="text-xl font-extrabold">{t.install.manualTitle}</h2>
              <ol className="mt-4 space-y-3">
                {[t.install.m1, t.install.m2, t.install.m3].map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                    <div className="min-w-0 pt-0.5">
                      {s}
                      {i === 1 && (
                        <div className="mt-2 flex items-center gap-2">
                          <code dir="ltr" className="min-w-0 flex-1 select-all truncate rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm">{short}</code>
                          <button type="button" className="btn-secondary min-h-0 px-3 py-2 text-sm" onClick={() => navigator.clipboard?.writeText(short).then(() => setCopied(true), () => undefined)}>{copied ? t.install.copied : t.install.copy}</button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              <button type="button" className="btn-primary mt-5 w-full" onClick={() => setManual(false)}>{t.install.ok}</button>
            </div>
          </div>
        )}
      </section>
    );
  }
  if (installed) return null;
  const dark = variant === "dark";
  const btn = dark
    ? "inline-flex min-h-12 items-center gap-2.5 rounded-2xl bg-white/10 px-4 py-2.5 text-start text-white ring-1 ring-white/25 transition hover:bg-white/20"
    : "inline-flex min-h-12 items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-2.5 text-start text-white shadow-soft transition hover:bg-slate-800";

  const steps: Record<Guide, { title: string; items: React.ReactNode[] }> = {
    inapp: { title: t.install.inappTitle, items: [<>{t.install.w1} <MoreVertical className="inline h-4 w-4 align-[-2px]" aria-label="⋮" /></>, t.install.w2, t.install.w3] },
  };

  const body = (
    <div data-testid="install-app">
      {heading && <p className={headingClass}>{heading}</p>}
      {done ? (
        <p className={`inline-flex items-center gap-2 font-semibold ${dark ? "text-emerald-300" : "text-emerald-700"}`}><CheckCircle2 className="h-5 w-5" aria-hidden /> {t.install.done}</p>
      ) : (
        <a
            href={APK_URL}
            download="ScolarIA.apk"
            className={btn}
            data-testid="install-android"
            onClick={(e) => {
              // dans WhatsApp, Snapchat… le téléchargement échoue : seul cas où l'on affiche une explication
              if (detect().inApp) { e.preventDefault(); setGuide("inapp"); }
              // sinon : téléchargement direct, sans fenêtre d'explication
            }}
          >
            <Download className="h-6 w-6 shrink-0" aria-hidden />
            <span className="font-bold">{t.install.download}</span>
          </a>
      )}
      {guide && (
        <div role="dialog" aria-modal="true" aria-labelledby="install-title" className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-3 sm:items-center" onClick={() => setGuide(null)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 id="install-title" className="text-xl font-extrabold">{steps[guide].title}</h2>
              <button type="button" onClick={() => setGuide(null)} className="rounded-full p-1 text-slate-500 hover:bg-slate-100" aria-label={t.install.close}><X className="h-5 w-5" /></button>
            </div>
            <ol className="mt-4 space-y-3">
              {steps[guide].items.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{t.install.note}</p>
            <button type="button" className="btn-primary mt-4 w-full" onClick={() => setGuide(null)}>{t.install.ok}</button>
          </div>
        </div>
      )}
    </div>
  );
  if (!card) return body;
  return (
    <section className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" data-testid="install-card">
      <div>
        <h2 className="font-bold">{card.title}</h2>
        <p className="mt-1 text-sm text-slate-600">{card.text}</p>
      </div>
      {body}
    </section>
  );
}
