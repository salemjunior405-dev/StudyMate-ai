"use client";
import { ListenButton } from "./ListenButton";
import { useEffect, useMemo, useState } from "react";
import { Sparkles, ChevronLeft, ChevronRight, Flag, Volume2, VolumeX } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox, Spinner, postJson, useErr } from "./ui";

type Card = { id: string; front: string; back: string; position: number; difficult: boolean };

export function FlashcardDeck({ courseId, initial }: { courseId: string; initial: Card[] }) {
  const { t } = useI18n();
  const toMsg = useErr();
  const [cards, setCards] = useState(initial);
  const [onlyDifficult, setOnlyDifficult] = useState(false);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lecture automatique de la face visible (activée par défaut, mémorisée sur l'appareil)
  // null tant que le choix enregistré n'est pas lu : évite de lancer la voix avant de le connaître
  const [autoRead, setAutoRead] = useState<boolean | null>(null);
  useEffect(() => setAutoRead(localStorage.getItem("fc-autoread") !== "0"), []);
  const toggleAutoRead = () => {
    const next = !autoRead;
    localStorage.setItem("fc-autoread", next ? "1" : "0");
    setAutoRead(next);
  };

  const deck = useMemo(() => (onlyDifficult ? cards.filter((c) => c.difficult) : cards), [cards, onlyDifficult]);
  const card = deck[Math.min(idx, Math.max(0, deck.length - 1))];

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const r = await postJson<{ cards: Card[] }>("/api/ai/flashcards", { courseId });
      setCards(r.cards);
      setIdx(0);
      setFlipped(false);
      setOnlyDifficult(false);
    } catch (e) {
      setError(toMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleDifficult(c: Card) {
    const value = !c.difficult;
    setCards((cs) => cs.map((x) => (x.id === c.id ? { ...x, difficult: value } : x)));
    const { error } = await createClient().from("flashcards").update({ difficult: value }).eq("id", c.id);
    if (error) {
      setCards((cs) => cs.map((x) => (x.id === c.id ? { ...x, difficult: !value } : x)));
      setError(t.err.generic);
    }
  }

  const go = (d: number) => {
    setFlipped(false);
    setIdx((i) => Math.min(Math.max(i + d, 0), deck.length - 1));
  };
  const difficultCount = cards.filter((c) => c.difficult).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" onClick={generate} disabled={busy}>
          <Sparkles className="h-4 w-4" aria-hidden /> {cards.length ? t.course.regenerate : t.course.generate}
        </button>
        {cards.length > 0 && (
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm">
            <button className={`rounded-lg px-3 py-1.5 ${!onlyDifficult ? "bg-white shadow-sm" : ""}`} onClick={() => { setOnlyDifficult(false); setIdx(0); setFlipped(false); }}>{t.fc.all} ({cards.length})</button>
            <button className={`rounded-lg px-3 py-1.5 ${onlyDifficult ? "bg-white shadow-sm" : ""}`} onClick={() => { setOnlyDifficult(true); setIdx(0); setFlipped(false); }} disabled={!difficultCount}>{t.fc.onlyDifficult} ({difficultCount})</button>
          </div>
        )}
      </div>
      {busy && <Spinner label={t.course.generating} />}
      <ErrorBox message={error} />
      {!card && !busy && <p className="card text-slate-600">{t.fc.none}</p>}
      {card && (
        <div className="mx-auto max-w-xl space-y-4">
          <p className="text-center text-sm text-slate-500">{Math.min(idx, deck.length - 1) + 1} / {deck.length} · {t.fc.flip}</p>
          <button className="flip-card block h-72 w-full" onClick={() => setFlipped((f) => !f)} aria-label={flipped ? t.fc.back : t.fc.front} data-testid="flashcard">
            <div className={`flip-inner relative h-full w-full ${flipped ? "flipped" : ""}`}>
              <div className="flip-face card absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <span className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-500">{t.fc.front}</span>
                <p className="text-lg font-semibold">{card.front}</p>
                {card.difficult && <Flag className="absolute right-4 top-4 h-4 w-4 text-amber-500" aria-label={t.fc.difficult} />}
              </div>
              <div className="flip-face flip-back absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-brand-600 p-6 text-center text-white shadow-sm">
                <span className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-100">{t.fc.back}</span>
                <p className="text-base">{card.back}</p>
              </div>
            </div>
          </button>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <ListenButton compact autoPlay={autoRead === true} key={card.id + String(flipped) + String(autoRead)} text={flipped ? card.back : card.front} />
            <button type="button" onClick={toggleAutoRead} className="chip-action" aria-pressed={autoRead === true} data-testid="autoread">
              {autoRead !== false ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />} {autoRead !== false ? t.fc.autoOn : t.fc.autoOff}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button className="btn-secondary" onClick={() => go(-1)} disabled={idx === 0}><ChevronLeft className="h-4 w-4" aria-hidden /> {t.fc.prev}</button>
            <button className={`btn ${card.difficult ? "bg-amber-100 text-amber-800" : "btn-ghost"}`} onClick={() => toggleDifficult(card)} aria-pressed={card.difficult} aria-label={card.difficult ? t.fc.unmark : t.fc.markDifficult}>
              <Flag className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">{card.difficult ? t.fc.unmark : t.fc.markDifficult}</span>
            </button>
            <button className="btn-secondary" onClick={() => go(1)} disabled={idx >= deck.length - 1}>{t.fc.next} <ChevronRight className="h-4 w-4" aria-hidden /></button>
          </div>
        </div>
      )}
    </div>
  );
}
