"use client";
import { useState } from "react";
import { Presentation, Quote, Sparkles, Table2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { STUDY_LEVELS } from "@/lib/plans";
import type { SummaryStored, SummaryTable } from "@/lib/ai/schemas";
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
        ...((s.tables ?? []).length ? [`${t.sum.tables}.`, ...(s.tables ?? []).map((tb) => `${tb.title}. ${tb.explanation}`)] : []),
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
          <div className="flex flex-wrap items-center gap-2">
            <ListenButton text={spoken} />
            {row && (
              <a href={`/api/summaries/${row.id}/pptx`} download className="chip-action" data-testid="pptx">
                <Presentation className="h-4 w-4" aria-hidden /> {t.sum.pptx}
              </a>
            )}
          </div>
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
          {(s.tables ?? []).map((tb, i) => <TableCard key={i} tb={tb} />)}
          <section className="card">
            <h3 className="font-semibold text-brand-700">{t.sum.keyPoints}</h3>
            <ul className="mt-2 list-disc space-y-1.5 ps-5 text-slate-700">{s.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>
          </section>
          {s.gaps.length > 0 && (
            <section className="card bg-amber-50 ring-amber-200">
              <h3 className="font-semibold text-amber-800">{t.sum.gaps}</h3>
              <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-amber-900">{s.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Tableau du cours remis au propre + explication.
 * Téléphone : une carte par ligne (« colonne : valeur »), lisible sans glisser de côté.
 * Grand écran : vrai tableau.
 */
function TableCard({ tb }: { tb: SummaryTable }) {
  const { locale } = useI18n();
  const colon = locale === "fr" ? " : " : ": ";
  const cols = Math.max(tb.headers.length, ...tb.rows.map((r) => r.length));
  const head = (i: number) => tb.headers[i] ?? "";
  return (
    <section className="card" data-testid="summary-table">
      <h3 className="flex items-center gap-2 font-semibold text-brand-700"><Table2 className="h-4 w-4 shrink-0" aria-hidden /> {tb.title}</h3>
      {tb.explanation && <p className="mt-2 leading-relaxed text-slate-700">{tb.explanation}</p>}
      <div className="mt-3 space-y-2 sm:hidden">
        {tb.rows.map((r, i) => (
          <dl key={i} className="rounded-xl bg-brand-50/60 p-3 ring-1 ring-brand-100">
            {Array.from({ length: cols }, (_, j) => (
              <div key={j} className={j === 0 ? "font-semibold text-ink" : "mt-1 text-sm"}>
                {j > 0 && head(j) && <dt className="inline text-slate-500">{head(j)}{colon}</dt>}
                <dd className="inline break-words">{r[j] ?? ""}</dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
      <div className="mt-3 hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>{Array.from({ length: cols }, (_, j) => <th key={j} className="border border-slate-200 bg-brand-600 px-3 py-2 text-start font-semibold text-white">{head(j)}</th>)}</tr>
          </thead>
          <tbody>
            {tb.rows.map((r, i) => (
              <tr key={i} className={i % 2 ? "bg-white" : "bg-brand-50/60"}>
                {Array.from({ length: cols }, (_, j) => <td key={j} className="border border-slate-200 px-3 py-2 align-top text-slate-700">{r[j] ?? ""}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
