"use client";
import { ListenButton } from "./ListenButton";
import { useState } from "react";
import { Sparkles, Check, X, Quote, RotateCcw } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import type { QuizQuestion } from "@/lib/ai/schemas";
import { ErrorBox, Spinner, postJson, useErr } from "./ui";

type Quiz = { id: string; questions: QuizQuestion[] };
type Attempt = { id: string; score: number; total: number; created_at: string };

export function QuizPlayer({ courseId, initial, attempts: initialAttempts }: { courseId: string; initial: Quiz | null; attempts: Attempt[] }) {
  const { t, locale } = useI18n();
  const toMsg = useErr();
  const [quiz, setQuiz] = useState<Quiz | null>(initial);
  const [answers, setAnswers] = useState<(number | null)[]>(() => Array(initial?.questions.length ?? 10).fill(null));
  const [current, setCurrent] = useState(0);
  const [result, setResult] = useState<{ score: number; total: number; answers: (number | null)[] } | null>(null);
  const [attempts, setAttempts] = useState(initialAttempts);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reset(q: Quiz | null) {
    setAnswers(Array(q?.questions.length ?? 10).fill(null));
    setCurrent(0);
    setResult(null);
  }

  async function generate() {
    setBusy(t.course.generating);
    setError(null);
    try {
      const q = await postJson<Quiz>("/api/ai/quiz", { courseId });
      setQuiz(q);
      setAttempts([]);
      reset(q);
    } catch (e) {
      setError(toMsg(e));
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!quiz) return;
    if (answers.some((a) => a === null)) return setError(t.quiz.answerAll);
    setBusy(t.common.loading);
    setError(null);
    try {
      const r = await postJson<Attempt & { answers: (number | null)[] }>(`/api/quiz/${quiz.id}/attempt`, { answers });
      setResult(r);
      setAttempts((a) => [r, ...a].slice(0, 5));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(toMsg(e));
    } finally {
      setBusy(null);
    }
  }

  const header = (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-primary" onClick={generate} disabled={!!busy}>
        <Sparkles className="h-4 w-4" aria-hidden /> {quiz ? t.course.regenerate : t.course.generate}
      </button>
      {result && (
        <button className="btn-secondary" onClick={() => reset(quiz)}><RotateCcw className="h-4 w-4" aria-hidden /> {t.quiz.retry}</button>
      )}
    </div>
  );

  if (!quiz) {
    return (
      <div className="space-y-4">
        {header}
        {busy && <Spinner label={busy} />}
        <ErrorBox message={error} />
        {!busy && <p className="card text-slate-600">{t.quiz.none}</p>}
      </div>
    );
  }

  const qs = quiz.questions;

  if (result) {
    const pct = Math.round((result.score / result.total) * 100);
    return (
      <div className="space-y-4">
        {header}
        <div className="card text-center" data-testid="quiz-score">
          <p className="text-sm text-slate-500">{t.quiz.score}</p>
          <p className={`text-4xl font-extrabold ${pct >= 50 ? "text-brand-700" : "text-red-600"}`}>{result.score} / {result.total}</p>
          <p className="text-slate-500">{pct} %</p>
        </div>
        <h2 className="text-lg font-semibold">{t.quiz.corrections}</h2>
        {qs.map((q, i) => {
          const mine = result.answers[i];
          const ok = mine === q.correct_index;
          return (
            <div key={i} className={`card ring-2 ${ok ? "ring-green-200" : "ring-red-200"}`}>
              <p className="font-semibold">{i + 1}. {q.question}</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {q.options.map((o, j) => (
                  <li key={j} className={`flex items-start gap-2 rounded-lg px-3 py-2 ${j === q.correct_index ? "bg-green-50 text-green-800" : j === mine ? "bg-red-50 text-red-700" : "text-slate-600"}`}>
                    {j === q.correct_index ? <Check className="mt-0.5 h-4 w-4 shrink-0" aria-label={t.quiz.correct} /> : j === mine ? <X className="mt-0.5 h-4 w-4 shrink-0" aria-label={t.quiz.yourAnswer} /> : <span className="w-4" />}
                    {o}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm"><span className="font-semibold text-brand-700">{t.quiz.explanation} : </span>{q.explanation}</p>
              <ListenButton compact className="mt-2" text={`${q.question} ${t.quiz.correct} : ${q.options[q.correct_index]}. ${t.quiz.explanation} : ${q.explanation}`} />
              <p className="mt-2 flex gap-1.5 text-xs italic text-slate-500">
                <Quote className="h-3 w-3 shrink-0" aria-hidden />
                <span>{t.quiz.fromCourse} : « {q.source_quote} »{!q.verified && <span className="ms-1 not-italic text-amber-700">— {t.quiz.unverified}</span>}</span>
              </p>
            </div>
          );
        })}
      </div>
    );
  }

  const q = qs[current];
  return (
    <div className="space-y-4">
      {header}
      {busy && <Spinner label={busy} />}
      <ErrorBox message={error} />
      <div className="card">
        <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
          <span>{t.quiz.question} {current + 1} {t.quiz.of} {qs.length}</span>
          <span>{answers.filter((a) => a !== null).length}/{qs.length}</span>
        </div>
        <div className="mb-4 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${((current + 1) / qs.length) * 100}%` }} /></div>
        <p className="text-lg font-semibold">{q.question}</p>
        <div className="mt-4 space-y-2" role="radiogroup">
          {q.options.map((o, j) => (
            <button
              key={j}
              role="radio"
              aria-checked={answers[current] === j}
              onClick={() => setAnswers((a) => a.map((v, k) => (k === current ? j : v)))}
              className={`w-full rounded-xl px-4 py-3 text-start text-sm ring-1 transition ${answers[current] === j ? "bg-brand-50 font-semibold text-brand-800 ring-2 ring-brand-500" : "bg-white ring-slate-200 hover:bg-slate-50"}`}
            >
              <span className="me-2 font-bold text-brand-600">{String.fromCharCode(65 + j)}.</span>{o}
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-between gap-2">
          <button className="btn-ghost" disabled={current === 0} onClick={() => setCurrent((c) => c - 1)}>{t.quiz.prev}</button>
          {current < qs.length - 1 ? (
            <button className="btn-primary" onClick={() => setCurrent((c) => c + 1)}>{t.quiz.next}</button>
          ) : (
            <button className="btn-primary" onClick={submit} disabled={!!busy}>{t.quiz.submit}</button>
          )}
        </div>
      </div>
      {attempts.length > 0 && (
        <div className="card">
          <h3 className="text-sm font-semibold text-slate-600">{t.quiz.attempts}</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {attempts.map((a) => (
              <li key={a.id} className="flex justify-between"><span>{new Date(a.created_at).toLocaleString(locale)}</span><span className="font-semibold">{a.score}/{a.total}</span></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
