import Link from "next/link";
import {
  ArrowRight, BookOpenText, Check, ChevronDown, FileUp, Headphones, Layers, ListChecks, Lock, MessageCircleQuestion,
  Quote, ScanText, ShieldCheck, Sparkles, Volume2, Wand2, TrendingUp,
} from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { Logo } from "@/components/brand/Logo";
import { PricingGrid } from "@/components/PricingGrid";
import { CURRENCY, PRICES } from "@/lib/payments";

export default async function Home() {
  const { t, locale } = await getDict();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const h = t.home;
  const ctaHref = user ? "/dashboard" : "/signup";
  const ctaLabel = user ? t.landing.ctaLogged : t.landing.cta;

  const features = [
    { icon: BookOpenText, title: t.landing.f1, desc: t.landing.f1d },
    { icon: ListChecks, title: t.landing.f2, desc: t.landing.f2d },
    { icon: Layers, title: t.landing.f3, desc: t.landing.f3d },
    { icon: MessageCircleQuestion, title: t.landing.f4, desc: t.landing.f4d },
    { icon: Headphones, title: h.f5, desc: h.f5d },
    { icon: ScanText, title: h.f6, desc: h.f6d },
  ];
  const steps = [
    { icon: FileUp, title: h.s1, desc: h.s1d },
    { icon: Wand2, title: h.s2, desc: h.s2d },
    { icon: TrendingUp, title: h.s3, desc: h.s3d },
  ];
  const faq = [[h.q1, h.a1], [h.q2, h.a2], [h.q3, h.a3], [h.q4, h.a4], [h.q5, h.a5]];

  return (
    <div className="min-h-dvh bg-white text-ink">
      {/* En-tête */}
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="StudyMate AI"><Logo /></Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 lg:flex">
            <a href="#fonctionnalites" className="hover:text-ink">{h.navFeatures}</a>
            <a href="#comment" className="hover:text-ink">{h.navHow}</a>
            <a href="#tarifs" className="hover:text-ink">{h.navPricing}</a>
            <a href="#faq" className="hover:text-ink">{h.navFaq}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitch persist={false} />
            {!user && <Link href="/login" className="px-2 text-sm font-semibold text-slate-700 hover:text-ink sm:px-3">{t.nav.login}</Link>}
            <Link href={ctaHref} className="btn-primary hidden px-4 py-2 text-sm sm:inline-flex">{user ? t.landing.ctaLogged : h.start}</Link>
          </div>
        </div>
      </header>

      {/* Héros */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,#dce7fe_0%,transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#eef2f9_1px,transparent_1px),linear-gradient(to_bottom,#eef2f9_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-brand-700 shadow-soft ring-1 ring-brand-100">
              <Sparkles className="h-4 w-4" aria-hidden /> {h.badge}
            </span>
            <h1 className="mt-6 text-[2.6rem] font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              {t.slogan.split(",")[0]},{" "}
              <span className="block bg-gradient-to-r from-brand-600 to-brand-900 bg-clip-text text-transparent">{t.slogan.split(",").slice(1).join(",").trim()}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">{t.landing.heroSub}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href={ctaHref} className="btn-primary px-6 py-3.5 text-base">
                {ctaLabel} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <a href="#tarifs" className="btn-secondary px-6 py-3.5 text-base">{h.seePricing}</a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-slate-600">
              {[h.trust1, h.trust2, h.trust3].map((x) => (
                <li key={x} className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" aria-hidden />{x}</li>
              ))}
            </ul>
          </div>

          {/* Aperçu de l'application (illustration construite en HTML) */}
          <div aria-hidden className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-brand-200/60 via-white to-amber-100/60 blur-2xl" />
            <div className="relative rounded-3xl bg-white p-5 shadow-[0_30px_80px_-20px_rgb(27_47_122/0.35)] ring-1 ring-slate-200">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">{h.mockSummary}</p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700"><Volume2 className="h-3.5 w-3.5" /> {t.audio.listen}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{h.mockOverview}</p>
              <p className="mt-4 text-xs font-bold uppercase tracking-wider text-brand-600">{h.mockKey}</p>
              <ul className="mt-2 space-y-2 text-sm">
                {[h.mockK1, h.mockK2].map((k) => <li key={k} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />{k}</li>)}
              </ul>
              <p className="mt-4 flex items-center gap-1.5 text-xs italic text-slate-500"><Quote className="h-3 w-3" /> {h.mockFrom}</p>
            </div>
            <div className="relative -mt-6 ml-8 rounded-3xl bg-white p-5 shadow-[0_30px_80px_-20px_rgb(27_47_122/0.35)] ring-1 ring-slate-200 sm:ml-16">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">{h.mockQuiz}</p>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{h.mockScore} 9/10</span>
              </div>
              <p className="mt-2 text-sm font-bold">{h.mockQ}</p>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 font-medium text-emerald-800 ring-1 ring-emerald-200"><Check className="h-4 w-4" /> {h.mockA1}</div>
                <div className="rounded-xl px-3 py-2 text-slate-500 ring-1 ring-slate-200">{h.mockA2}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Comment ça marche */}
      <section id="comment" className="scroll-mt-20 border-y border-slate-100 bg-canvas py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="eyebrow text-center">{h.howEyebrow}</p>
          <h2 className="mx-auto mt-3 max-w-2xl text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{h.howTitle}</h2>
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="card relative p-6">
                <span className="absolute right-5 top-5 text-5xl font-extrabold text-slate-100">{i + 1}</span>
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lift"><s.icon className="h-6 w-6" aria-hidden /></span>
                <h3 className="mt-5 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-slate-600">{s.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Fonctionnalités */}
      <section id="fonctionnalites" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="eyebrow text-center">{h.featEyebrow}</p>
          <h2 className="mx-auto mt-3 max-w-2xl text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{h.featTitle}</h2>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="group rounded-3xl bg-white p-6 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-soft">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 transition group-hover:bg-brand-600 group-hover:text-white">
                  <f.icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
                <p className="mt-1.5 text-slate-600">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Fiabilité */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-center gap-10 overflow-hidden rounded-[2rem] bg-ink px-6 py-14 text-white sm:px-12 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-300">{h.reliableEyebrow}</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{h.reliableTitle}</h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-300">{h.reliableText}</p>
          </div>
          <ul className="space-y-4">
            {[{ i: Quote, x: h.r1 }, { i: ShieldCheck, x: h.r2 }, { i: Lock, x: h.r3 }].map(({ i: I, x }) => (
              <li key={x} className="flex items-center gap-4 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-brand-200"><I className="h-5 w-5" aria-hidden /></span>
                <span className="font-medium">{x}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Tarifs */}
      <section id="tarifs" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="eyebrow text-center">{h.priceEyebrow}</p>
          <h2 className="mx-auto mt-3 max-w-2xl text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{h.priceTitle}</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">{h.priceSub}</p>
          <div className="mt-14">
            <PricingGrid
              t={t} locale={locale} prices={PRICES} currency={CURRENCY}
              action={(plan) => (
                <Link href={user ? (plan === "free" ? "/dashboard" : "/premium") : "/signup"} className={`${plan === "premium_annual" ? "btn bg-white text-brand-800 hover:bg-brand-50" : plan === "free" ? "btn-secondary" : "btn-primary"} w-full`}>
                  {plan === "free" ? t.plans.startFree : t.plans.choose}
                </Link>
              )}
            />
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">{t.prem.methods}</p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-slate-100 bg-canvas py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{h.faqTitle}</h2>
          <div className="mt-10 divide-y divide-slate-200 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
            {faq.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 leading-relaxed text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Appel final */}
      <section className="px-4 py-20 sm:px-6">
        <div className="relative mx-auto max-w-4xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-600 to-brand-900 px-6 py-14 text-center text-white shadow-lift">
          <div aria-hidden className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
          <div aria-hidden className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-white/5" />
          <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">{h.finalTitle}</h2>
          <p className="relative mt-3 text-lg text-brand-100">{h.finalSub}</p>
          <Link href={ctaHref} className="btn relative mt-8 bg-white px-7 py-3.5 text-base text-brand-800 hover:bg-brand-50">
            {ctaLabel} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <Logo />
          <p>© {new Date().getFullYear()} StudyMate AI · {h.footer}</p>
        </div>
      </footer>
    </div>
  );
}
