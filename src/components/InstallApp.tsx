"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Download, MoreVertical, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

type Guide = "apk" | "android" | "inapp";

/** Application Android (APK signé, qui ouvre ScolarIA en plein écran). */
export const APK_URL = "/download/ScolarIA.apk";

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
  const [canPrompt, setCanPrompt] = useState(false);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      /ScolarIAApp\//.test(navigator.userAgent); // déjà dans l'application Android

    setInstalled(standalone || detect().ios);
    setCanPrompt(Boolean(window.__smInstall));
    const ready = () => setCanPrompt(true);
    const ok = () => { setDone(true); setCanPrompt(false); };
    window.addEventListener("sm-install-ready", ready);
    window.addEventListener("sm-installed", ok);
    return () => { window.removeEventListener("sm-install-ready", ready); window.removeEventListener("sm-installed", ok); };
  }, []);

  async function promptNow() {
    const p = window.__smInstall;
    if (!p) return;
    setGuide(null);
    await p.prompt();
    const choice = await p.userChoice.catch(() => ({ outcome: "dismissed" }));
    if (choice.outcome === "accepted") setDone(true);
    window.__smInstall = null;
    setCanPrompt(false);
  }

  if (installed) return null;
  const dark = variant === "dark";
  const btn = dark
    ? "inline-flex min-h-12 items-center gap-2.5 rounded-2xl bg-white/10 px-4 py-2.5 text-left text-white ring-1 ring-white/25 transition hover:bg-white/20"
    : "inline-flex min-h-12 items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-2.5 text-left text-white shadow-soft transition hover:bg-slate-800";

  const steps: Record<Guide, { title: string; items: React.ReactNode[] }> = {
    apk: { title: t.install.apkTitle, items: [t.install.k1, t.install.k2, t.install.k3, t.install.k4] },
    android: { title: t.install.androidTitle, items: [<>{t.install.a1} <MoreVertical className="inline h-4 w-4 align-[-2px]" aria-label="⋮" /></>, t.install.a2, t.install.a3, t.install.a4] },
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
              // dans WhatsApp, Snapchat… le téléchargement échoue souvent : on fait d'abord ouvrir Chrome
              if (detect().inApp) { e.preventDefault(); setGuide("inapp"); return; }
              setGuide("apk");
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
            {guide === "android" && canPrompt && (
              <button type="button" className="btn-primary mt-5 w-full py-3.5 text-base" onClick={promptNow} data-testid="install-now">
                <Download className="h-5 w-5" aria-hidden /> {t.install.now}
              </button>
            )}
            {guide === "apk" ? (
              <>
                <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{t.install.apkNote}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-brand-700">
                  <a href={APK_URL} download="ScolarIA.apk" data-testid="apk-again">{t.install.again}</a>
                  <button type="button" onClick={() => setGuide("android")}>{t.install.other}</button>
                </div>
              </>
            ) : (
              <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{t.install.note}</p>
            )}
            <button type="button" className={guide === "android" && canPrompt ? "btn-secondary mt-3 w-full" : "btn-primary mt-4 w-full"} onClick={() => setGuide(null)}>{t.install.ok}</button>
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
