"use client";
import Link from "next/link";
import { Check, Quote } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { Logo } from "./brand/Logo";
import { LanguageSwitch } from "./LanguageSwitch";

/** Cadre commun des pages de connexion / inscription / mot de passe. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-ink p-12 text-white lg:flex lg:flex-col">
        <div aria-hidden className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/5" />
        <div aria-hidden className="absolute -bottom-32 left-10 h-96 w-96 rounded-full bg-brand-400/10" />
        <Link href="/" className="relative"><Logo light /></Link>
        <div className="relative my-auto max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">{t.slogan}</h2>
          <ul className="mt-8 space-y-4 text-lg text-brand-100">
            {[t.landing.f1d, t.landing.f2d, t.home.f5d].map((x) => (
              <li key={x} className="flex gap-3"><span className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15"><Check className="h-4 w-4" aria-hidden /></span>{x}</li>
            ))}
          </ul>
          <p className="mt-10 flex gap-3 rounded-2xl bg-white/10 p-5 text-brand-50 ring-1 ring-white/15">
            <Quote className="h-5 w-5 shrink-0 text-amber-300" aria-hidden /> {t.home.reliableText}
          </p>
        </div>
      </aside>
      <main className="flex flex-col bg-white">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Link href="/" className="lg:invisible"><Logo /></Link>
          <LanguageSwitch persist={false} />
        </div>
        <div className="flex flex-1 items-start justify-center px-5 pb-12 pt-4 sm:items-center sm:pt-0">
          <div className="w-full max-w-md">
            <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-2 text-slate-600">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
