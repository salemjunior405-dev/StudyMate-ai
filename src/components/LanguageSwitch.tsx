"use client";
import { useRouter } from "next/navigation";
import { useI18n, setLocaleCookie } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/dict";

/** Sélecteur FR | EN | ع : la langue affichée en bleu est la langue active ; toucher l'autre change la langue. */
export function LanguageSwitch({ persist = true }: { persist?: boolean }) {
  const { locale } = useI18n();
  const router = useRouter();
  async function choose(l: Locale) {
    if (l === locale) return;
    setLocaleCookie(l);
    if (persist) {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) await supabase.from("profiles").update({ locale: l }).eq("id", user.id);
    }
    router.refresh();
  }
  return (
    <div role="group" aria-label="Langue / Language" className="flex rounded-full border border-slate-200 bg-white p-0.5 text-xs font-bold">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => choose(l)}
          aria-pressed={l === locale}
          aria-label={LOCALE_NAMES[l]}
          lang={l}
          className={`rounded-full px-2 py-1.5 transition ${l === locale ? "bg-brand-600 text-white" : "text-slate-500 hover:text-brand-700"}`}
        >
          {l === "ar" ? "ع" : l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
