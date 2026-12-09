import Link from "next/link";
import { BookOpenText, ListChecks, Layers, MessageCircleQuestion, GraduationCap, Smartphone } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { LanguageSwitch } from "@/components/LanguageSwitch";

export default async function Home() {
  const { t } = await getDict();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const features = [
    { icon: BookOpenText, title: t.landing.f1, desc: t.landing.f1d },
    { icon: ListChecks, title: t.landing.f2, desc: t.landing.f2d },
    { icon: Layers, title: t.landing.f3, desc: t.landing.f3d },
    { icon: MessageCircleQuestion, title: t.landing.f4, desc: t.landing.f4d },
  ];
  return (
    <div className="min-h-dvh bg-white">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <span className="flex items-center gap-2 text-lg font-bold text-brand-700">
          <GraduationCap className="h-7 w-7" aria-hidden /> StudyMate AI
        </span>
        <div className="flex items-center gap-1">
          <LanguageSwitch persist={false} />
          {!user && <Link href="/login" className="btn-ghost">{t.nav.login}</Link>}
        </div>
      </header>

      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:py-24">
          <h1 className="text-4xl font-extrabold tracking-tight text-brand-900 sm:text-5xl">StudyMate AI</h1>
          <p className="mt-3 text-xl font-semibold text-brand-600">{t.slogan}</p>
          <p className="mx-auto mt-5 max-w-xl text-slate-600">{t.landing.heroSub}</p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href={user ? "/dashboard" : "/signup"} className="btn-primary px-6 text-base">
              {user ? t.landing.ctaLogged : t.landing.cta}
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-12 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="card">
            <f.icon className="h-8 w-8 text-brand-600" aria-hidden />
            <h2 className="mt-3 font-semibold text-slate-900">{f.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{f.desc}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-16">
        <div className="flex items-start gap-3 rounded-2xl bg-brand-600 p-5 text-white">
          <Smartphone className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
          <p className="text-sm">{t.landing.install}</p>
        </div>
      </section>
    </div>
  );
}
