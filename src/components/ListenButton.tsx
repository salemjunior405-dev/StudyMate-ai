"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

/**
 * Lecture à voix haute avec la synthèse vocale du téléphone / navigateur (gratuite, hors quota IA).
 * Un seul lecteur à la fois dans toute l'application.
 */
const RATES = [1, 1.25, 1.5, 0.85];
let activeOwner: symbol | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

/** Découpe en morceaux courts (Chrome Android coupe les très longues phrases). */
export function chunkText(text: string, max = 220): string[] {
  const clean = text.replace(/\*\*|__|`|#+ /g, "").replace(/\s+/g, " ").trim();
  const sentences = clean.match(/[^.!?;:…]+[.!?;:…]*\s*/g) ?? [clean];
  const out: string[] = [];
  let cur = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > max) {
      if (cur) { out.push(cur); cur = ""; }
      for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max));
      continue;
    }
    if ((cur + " " + s).trim().length > max) { out.push(cur); cur = s; } else cur = (cur + " " + s).trim();
  }
  if (cur) out.push(cur);
  return out;
}

function pickVoice(lang: string) {
  const voices = window.speechSynthesis.getVoices();
  const base = lang.slice(0, 2);
  return (
    voices.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase() && v.localService) ??
    voices.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase()) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(base))
  );
}

export function ListenButton({ text, compact, className = "" }: { text: string; compact?: boolean; className?: string }) {
  const { t, locale } = useI18n();
  const me = useRef(Symbol("listen"));
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [rateIdx, setRateIdx] = useState(0);
  const queue = useRef<string[]>([]);
  const pos = useRef(0);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    const onOther = () => { if (activeOwner !== me.current) setState("idle"); };
    listeners.add(onOther);
    const owner = me.current;
    return () => {
      listeners.delete(onOther);
      if (activeOwner === owner) { window.speechSynthesis.cancel(); activeOwner = null; }
    };
  }, []);

  function speakFrom(i: number, rate: number) {
    const synth = window.speechSynthesis;
    if (i >= queue.current.length) { setState("idle"); activeOwner = null; return; }
    pos.current = i;
    const u = new SpeechSynthesisUtterance(queue.current[i]);
    const lang = locale === "en" ? "en-US" : "fr-FR";
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = rate;
    u.onend = () => { if (activeOwner === me.current) speakFrom(i + 1, rate); };
    u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") { setState("idle"); activeOwner = null; } };
    synth.speak(u);
  }

  function start(rate = RATES[rateIdx]) {
    const synth = window.speechSynthesis;
    synth.cancel();
    activeOwner = me.current;
    notify();
    queue.current = chunkText(text);
    setState("playing");
    // getVoices() peut être vide au premier appel sur Android : on attend brièvement le chargement.
    if (!synth.getVoices().length) {
      const go = () => { synth.removeEventListener("voiceschanged", go); if (activeOwner === me.current) speakFrom(0, rate); };
      synth.addEventListener("voiceschanged", go);
      setTimeout(go, 400);
    } else speakFrom(0, rate);
  }

  function toggle() {
    const synth = window.speechSynthesis;
    if (state === "idle") return start();
    if (state === "playing") { synth.pause(); setState("paused"); return; }
    synth.resume(); setState("playing");
  }

  function stop() {
    window.speechSynthesis.cancel();
    activeOwner = null;
    setState("idle");
  }

  function changeRate() {
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    if (state !== "idle") { window.speechSynthesis.cancel(); activeOwner = me.current; setState("playing"); speakFrom(pos.current, RATES[next]); }
  }

  if (!supported || !text.trim()) return null;
  const label = state === "playing" ? t.audio.pause : state === "paused" ? t.audio.resume : t.audio.listen;
  const Icon = state === "playing" ? Pause : state === "paused" ? Play : Volume2;
  return (
    <div className={`inline-flex items-center gap-1 ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className={compact
          ? "inline-flex h-9 items-center gap-1.5 rounded-full bg-white/90 px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-200"
          : "btn-secondary"}
      >
        <Icon className="h-4 w-4" aria-hidden /> {label}
      </button>
      {state !== "idle" && (
        <>
          <button type="button" onClick={changeRate} className="h-9 rounded-full bg-white px-2.5 text-sm font-bold text-brand-700 ring-1 ring-brand-200" aria-label={t.audio.speed}>
            {RATES[rateIdx]}×
          </button>
          <button type="button" onClick={stop} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 ring-1 ring-slate-200" aria-label={t.audio.stop}>
            <Square className="h-4 w-4" aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}
