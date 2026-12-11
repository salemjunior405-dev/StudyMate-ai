import { InstallApp } from "@/components/InstallApp";
import Link from "next/link";
import { ArrowRight, BookOpen, Crown, FileUp, Headphones, Sparkles, Zap } from "lucide-react";
import { getSession, monthlyUsage, monthlyVoiceUsage } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { CourseCard } from "@/components/CourseCard";
import { voiceDuration } from "@/components/PricingGrid";

function Meter({ value, max }: { value: number; max: number }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return (
    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className={`h-full rounded-full ${pct >= 90 ? "bg-red-500" : "bg-gradient-to-r from-brand-500 to-brand-700"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default async function Dashboard() {
  const { supabase, profile, plan, limits } = await getSession();
  const { t, locale } = await getDict();
  const [used, voiceUsed, coursesRes, countRes] = await Promise.all([
    monthlyUsage(supabase),
    monthlyVoiceUsage(supabase),
    supabase.from("courses").select("id, title, source_type, char_count, created_at").order("created_at", { ascending: false }).limit(6),
    supabase.from("courses").select("id", { count: "exact", head: true }),
  ]);
  const courses = coursesRes.data ?? [];
  const firstName = (profile?.full_name ?? "").split(" ")[0];
  const planName = plan === "premium_annual" ? t.plans.annual : plan === "premium" ? t.plans.monthly : t.plans.free;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{t.dash.hello}{firstName ? `, ${firstName}` : ""} 👋</h1>
          <p className="mt-1 text-lg text-slate-600">{t.dash.today}</p>
        </div>
        <Link href="/courses/new" className="btn-primary px-5"><FileUp className="h-5 w-5" aria-hidden /> {t.dash.import}</Link>
      </div>

      {plan === "free" && (used >= limits.aiGenerationsPerMonth * 0.75 || voiceUsed >= limits.voiceSecondsPerMonth * 0.75) && (() => {
        const gensLeft = Math.max(0, limits.aiGenerationsPerMonth - used);
        const voiceLeft = Math.max(0, limits.voiceSecondsPerMonth - voiceUsed);
        return (
          <div data-testid="near-limit" className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold text-amber-900">{gensLeft === 0 ? t.dash.outTitle : t.dash.nearTitle} : {gensLeft} {t.dash.nearGens} · {voiceDuration(t, voiceLeft)} {t.dash.nearVoice}</p>
              <p className="mt-1 text-sm text-amber-800">{t.dash.nearText}</p>
            </div>
            <Link href="/premium" data-testid="near-limit-cta" className="btn-primary shrink-0 px-5"><Sparkles className="h-4 w-4" aria-hidden /> {t.dash.upgrade}</Link>
          </div>
        );
      })()}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 sm:text-sm">{t.dash.usage}</p>
            <span className="rounded-lg bg-brand-50 p-1.5 text-brand-600"><Zap className="h-4 w-4" aria-hidden /></span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl" data-testid="usage">{used} / {limits.aiGenerationsPerMonth}</p>
          <Meter value={used} max={limits.aiGenerationsPerMonth} />
        </div>
        <div className="card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 sm:text-sm">{t.dash.voice}</p>
            <span className="rounded-lg bg-violet-50 p-1.5 text-violet-600"><Headphones className="h-4 w-4" aria-hidden /></span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {voiceDuration(t, voiceUsed)} <span className="block text-sm font-semibold text-slate-400 sm:inline sm:text-base">/ {voiceDuration(t, limits.voiceSecondsPerMonth)}</span>
          </p>
          <Meter value={voiceUsed} max={limits.voiceSecondsPerMonth} />
        </div>
        <div className="card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 sm:text-sm">{t.dash.courses}</p>
            <span className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600"><BookOpen className="h-4 w-4" aria-hidden /></span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{countRes.count ?? 0}</p>
          <Link href="/history" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">{t.dash.seeAll} <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
        </div>
        {plan === "free" ? (
          <Link href="/premium" className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 p-5 text-white shadow-lift">
            <Sparkles className="absolute -right-3 -top-3 h-20 w-20 text-white/10" aria-hidden />
            <p className="text-sm font-semibold text-brand-100">{t.dash.plan}</p>
            <p className="mt-3 text-2xl font-extrabold">{planName}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-amber-300">{t.dash.upgrade} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden /></span>
          </Link>
        ) : (
          <div className="card bg-amber-50 ring-amber-200">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-amber-800">{t.dash.plan}</p>
              <Crown className="h-5 w-5 text-amber-500" aria-hidden />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-amber-950">{planName}</p>
            {profile?.plan_expires_at && (
              <p className="mt-2 text-sm text-amber-800">{t.dash.until} {new Date(profile.plan_expires_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</p>
            )}
          </div>
        )}
      </div>

      <InstallApp card={{ title: t.install.title, text: t.install.text }} />

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">{t.dash.recent}</h2>
          {courses.length > 0 && <Link href="/history" className="text-sm font-semibold text-brand-700">{t.dash.seeAll}</Link>}
        </div>
        {courses.length ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {courses.map((c) => <CourseCard key={c.id} c={c} locale={locale} />)}
          </div>
        ) : (
          <div className="card flex flex-col items-center px-6 py-12 text-center">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100"><FileUp className="h-8 w-8" aria-hidden /></span>
            <h3 className="mt-5 text-xl font-bold">{t.dash.emptyTitle}</h3>
            <p className="mt-2 max-w-md text-slate-600">{t.dash.emptyText}</p>
            <Link href="/courses/new" className="btn-primary mt-6 px-6">{t.dash.import}</Link>
          </div>
        )}
      </section>
    </div>
  );
}

