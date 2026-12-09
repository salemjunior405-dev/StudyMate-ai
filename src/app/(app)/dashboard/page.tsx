import Link from "next/link";
import { Upload, Crown } from "lucide-react";
import { getSession, monthlyUsage } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { CourseCard } from "@/components/CourseCard";

export default async function Dashboard() {
  const { supabase, profile, plan, limits } = await getSession();
  const { t, locale } = await getDict();
  const used = await monthlyUsage(supabase);
  const { data: courses } = await supabase
    .from("courses")
    .select("id, title, source_type, char_count, created_at")
    .order("created_at", { ascending: false })
    .limit(6);
  const pct = Math.min(100, Math.round((used / limits.aiGenerationsPerMonth) * 100));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.dash.hello}{profile?.full_name ? `, ${profile.full_name}` : ""} 👋</h1>
        <p className="text-slate-600">{t.slogan}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card">
          <p className="text-sm text-slate-500">{t.dash.usage}</p>
          <p className="mt-1 text-2xl font-bold" data-testid="usage">{used} / {limits.aiGenerationsPerMonth}</p>
          <div className="mt-3 h-2 rounded-full bg-slate-100">
            <div className={`h-2 rounded-full ${pct >= 90 ? "bg-red-500" : "bg-brand-600"}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="card flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{t.dash.plan}</p>
            <p className="mt-1 text-2xl font-bold">{plan === "premium" ? t.dash.premium : t.dash.free}</p>
          </div>
          {plan === "free" && (
            <Link href="/premium" className="btn-secondary"><Crown className="h-4 w-4" aria-hidden /> Premium</Link>
          )}
        </div>
      </div>

      <Link href="/courses/new" className="btn-primary w-full sm:w-auto"><Upload className="h-4 w-4" aria-hidden /> {t.dash.import}</Link>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t.dash.recent}</h2>
          <Link href="/history" className="text-sm font-medium text-brand-700">{t.dash.seeAll}</Link>
        </div>
        {courses?.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {courses.map((c) => <CourseCard key={c.id} c={c} locale={locale} />)}
          </div>
        ) : (
          <p className="card text-slate-600">{t.dash.empty}</p>
        )}
      </section>
    </div>
  );
}
