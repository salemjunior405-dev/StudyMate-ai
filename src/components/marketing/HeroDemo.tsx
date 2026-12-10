"use client";
import { useEffect, useState } from "react";
import { Check, Quote, Volume2 } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";

/** Aperçu de l'application : fait défiler plusieurs filières pour montrer qu'elle sert à tous les cours. */
export function HeroDemo({ h, listen }: { h: Dict["home"]; listen: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((x) => (x + 1) % h.demos.length), 4500);
    return () => clearInterval(id);
  }, [paused, h.demos.length]);
  const d = h.demos[i];

  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none" data-testid="hero-demo">
      <div aria-hidden className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-brand-200/60 via-white to-amber-100/60 blur-2xl" />
      <div className="relative mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label={h.mockAll}>
        {h.demos.map((x, k) => (
          <button
            key={x.subject}
            type="button"
            role="tab"
            aria-selected={k === i}
            onClick={() => { setI(k); setPaused(true); }}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${k === i ? "bg-brand-600 text-white shadow-lift" : "bg-white/80 text-slate-600 ring-1 ring-slate-200 hover:text-brand-700"}`}
          >
            {x.subject}
          </button>
        ))}
        <span className="text-sm font-medium text-slate-500">+ {h.mockAll.toLowerCase()}</span>
      </div>
      <div aria-hidden key={i} className="animate-[fadein_.4s_ease-out]">
        <div className="relative rounded-3xl bg-white p-5 shadow-[0_30px_80px_-20px_rgb(27_47_122/0.35)] ring-1 ring-slate-200">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold">{h.mockSummary} · {d.title}</p>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700"><Volume2 className="h-3.5 w-3.5" /> {listen}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{d.overview}</p>
          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-brand-600">{h.mockKey}</p>
          <ul className="mt-2 space-y-2 text-sm">
            {[d.k1, d.k2].map((k) => <li key={k} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />{k}</li>)}
          </ul>
          <p className="mt-4 flex items-center gap-1.5 text-xs italic text-slate-500"><Quote className="h-3 w-3" /> {h.mockFrom}</p>
        </div>
        <div className="relative -mt-6 ml-8 rounded-3xl bg-white p-5 shadow-[0_30px_80px_-20px_rgb(27_47_122/0.35)] ring-1 ring-slate-200 sm:ml-16">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">{h.mockQuiz}</p>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{h.mockScore} 9/10</span>
          </div>
          <p className="mt-2 text-sm font-bold">{d.q}</p>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 font-medium text-emerald-800 ring-1 ring-emerald-200"><Check className="h-4 w-4" /> {d.a1}</div>
            <div className="rounded-xl px-3 py-2 text-slate-500 ring-1 ring-slate-200">{d.a2}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
