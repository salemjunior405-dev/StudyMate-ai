import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { CourseCard } from "@/components/CourseCard";

export default async function HistoryPage() {
  const { supabase, plan, limits } = await getSession();
  const { t, locale } = await getDict();
  let q = supabase
    .from("courses")
    .select("id, title, source_type, char_count, created_at, summaries(count), quizzes(id, quiz_attempts(score, total)), flashcards(count)")
    .order("created_at", { ascending: false });
  if (Number.isFinite(limits.historyItems)) q = q.limit(limits.historyItems);
  const { data: courses } = await q;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t.hist.title}</h1>
      {plan === "free" && <p className="text-sm text-slate-500">{t.hist.limited}</p>}
      {!courses?.length && <p className="card text-slate-600">{t.hist.empty}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {courses?.map((c) => {
          const sums = (c.summaries as unknown as { count: number }[])[0]?.count ?? 0;
          const cards = (c.flashcards as unknown as { count: number }[])[0]?.count ?? 0;
          const quizzes = c.quizzes as unknown as { id: string; quiz_attempts: { score: number; total: number }[] }[];
          const best = quizzes.flatMap((qz) => qz.quiz_attempts).reduce<number | null>((b, a) => Math.max(b ?? 0, Math.round((a.score / a.total) * 100)), null);
          return (
            <CourseCard
              key={c.id}
              c={c}
              locale={locale}
              extra={
                <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-brand-700">
                  <span>{sums} {t.hist.summaries}</span>
                  <span>{quizzes.length} {t.hist.quizzes}</span>
                  <span>{cards} {t.hist.cards}</span>
                  {best !== null && <span className="font-semibold">{t.hist.best} : {best} %</span>}
                </p>
              }
            />
          );
        })}
      </div>
    </div>
  );
}
