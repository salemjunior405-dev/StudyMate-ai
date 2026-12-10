"use client";
import { useState } from "react";
import { Sparkles, Quote } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { STUDY_LEVELS } from "@/lib/plans";
import type { SummaryStored } from "@/lib/ai/schemas";
import { ErrorBox, Spinner, postJson, useErr } from "./ui";
import { ListenButton } from "./ListenButton";

type Row = { id: string; study_level: string; content: SummaryStored; created_at: string };

export function SummaryView({ courseId, defaultLevel, initial }: { courseId: string; defaultLevel: string; initial: Row | null }) {
  const { t } = useI18n();
  const toMsg = useErr();
  const [row, setRow] = useState<Row | null>(initial);
  const [level, setLevel] = useState(initial?.study_level ?? defaultLevel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setRow(await postJson<Row>("/api/ai/summary", { courseId, level }));
    } catch (e) {
      setError(toMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const s = row?.content;
  const spoken = s
    ? [
        s.title + ".",
        `${t.sum.overview}. ${s.overview}`,
        `${t.sum.essentials}.`, ...s.essentials.map((e) => `${e.concept} : ${e.explanation}`),
        ...(s.definitions.length ? [`${t.sum.definitions}.`, ...s.definitions.map((d) => `${d.term} : ${d.definition}`)] : []),
        `${t.sum.keyPoints}.`, ...s.key_points,
        ...(s.gaps.length ? [`${t.sum.gaps}.`, ...s.gaps] : []),
      ].map((x) => (/[.!?]$/.test(x.trim()) ? x : x + ".")).join(" ")
    : "";
  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="label" htmlFor="level">{t.course.level}</label>
          <select id="level" className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
            {STUDY_LEVELS.map((l) => <option key={l} value={l}>{t.levels[l]}</option>)}
          </select>
        </div>
        <button className="btn-primary" onClick={generate} disabled={busy}>
          <Sparkles className="h-4 w-4" aria-hidden /> {row ? t.course.regenerate : t.course.generate}
        </button>
      </div>
      {busy && <Spinner label={t.course.generating} />}
      <ErrorBox message={error} />
      {!s && !busy && <p className="card text-slate-600">{t.sum.none}</p>}
      {s && (
        <div className="space-y-4" data-testid="summary">
          <ListenButton text={spoken} />
          <section className="card">
            <h2 className="text-lg font-bold text-brand-900">{s.title}</h2>
            <h3 className="mt-3 font-semibold text-brand-700">{t.sum.overview}</h3>
            <p className="mt-1 leading-relaxed text-slate-700">{s.overview}</p>
          </section>
          <section className="card">
            <h3 className="font-semibold text-brand-700">{t.sum.essentials}</h3>
            <ul className="mt-2 space-y-3">
              {s.essentials.map((e, i) => (
                <li key={i}><span className="font-semibold">{e.concept}</span> — <span className="text-slate-700">{e.explanation}</span></li>
              ))}
            </ul>
          </section>
          {s.definitions.length > 0 && (
            <section className="card">
              <h3 className="font-semibold text-brand-700">{t.sum.definitions}</h3>
              <dl className="mt-2 space-y-3">
                {s.definitions.map((d, i) => (
                  <div key={i}>
                    <dt className="font-semibold">{d.term}</dt>
                    <dd className="text-slate-700">{d.definition}</dd>
                    <dd className="mt-1 flex gap-1.5 text-xs italic text-slate-500"><Quote className="h-3 w-3 shrink-0" aria-hidden />{d.source_quote}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section className="card">
            <h3 className="font-semibold text-brand-700">{t.sum.keyPoints}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-700">{s.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>
          </section>
          {s.gaps.length > 0 && (
            <section className="card bg-amber-50 ring-amber-200">
              <h3 className="font-semibold text-amber-800">{t.sum.gaps}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">{s.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
