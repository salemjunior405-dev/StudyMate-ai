"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Square, Volume2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { UpgradeLink } from "@/components/ui";

/**
 * Lecture à voix haute.
 *  1. Voix naturelle (IA, générée par le serveur, MP3 mis en cache) — passage par passage, le suivant est préparé
 *     pendant la lecture du précédent.
 *  2. Si elle est indisponible (quota atteint, service saturé), on continue AUTOMATIQUEMENT avec la voix du téléphone.
 * Un seul lecteur actif dans toute l'application.
 */
const RATES = [1, 1.25, 1.5, 0.85];
let activeOwner: symbol | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

/** Découpe en passages (phrases entières). */
export function chunkText(text: string, max = 220): string[] {
  const clean = text.replace(/\*\*|__|`|#+\s*|^\s*([-*_]\s*){3,}$/gm, "").replace(/\s+/g, " ").trim();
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
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const l = lang.toLowerCase();
  const same = voices.filter((v) => v.lang.replace("_", "-").toLowerCase() === l);
  // voix « réseau » de Google / naturelles d'abord : bien meilleures que les voix locales basiques
  // secours (voix du téléphone) : voix d'homme si le téléphone en propose une, de préférence de bonne qualité
  const male = /thomas|nicolas|daniel|aaron|fred|alex|male|homme|-frb-|-frd-/i;
  const good = /google|natural|neural|premium|enhanced/i;
  return (
    same.find((v) => male.test(v.name) && good.test(v.name)) ??
    same.find((v) => male.test(v.name)) ??
    same.find((v) => good.test(v.name)) ??
    same[0] ??
    voices.find((v) => v.lang.toLowerCase().startsWith(l.slice(0, 2)))
  );
}

type State = "idle" | "loading" | "playing" | "paused";

export function ListenButton({ text, compact, autoPlay, className = "" }: { text: string; compact?: boolean; autoPlay?: boolean; className?: string }) {
  const { t, locale } = useI18n();
  const me = useRef(Symbol("listen"));
  const [state, setState] = useState<State>("idle");
  const [rateIdx, setRateIdx] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const chunks = useRef<string[]>([]);
  const pos = useRef(0);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<number, Promise<string>>()); // index → URL d'objet MP3
  const mode = useRef<"natural" | "device">("natural");
  const rateRef = useRef(RATES[0]);
  const run = useRef(0); // invalide les lectures précédentes après arrêt / relance

  useEffect(() => {
    const onOther = () => { if (activeOwner !== me.current) hardStop(); };
    listeners.add(onOther);
    const owner = me.current;
    return () => {
      listeners.delete(onOther);
      if (activeOwner === owner) { hardStop(); activeOwner = null; }
    };
  }, []);

  // Lecture automatique (cartes mémoire) : démarre dès l'affichage du texte
  useEffect(() => {
    if (autoPlay && text.trim()) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function fetchChunk(i: number): Promise<string> {
    if (!cache.current.has(i)) {
      const p = fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: chunks.current[i], locale }) })
        .then(async (r) => {
          if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? "voiceUnavailable");
          return URL.createObjectURL(await r.blob());
        });
      p.catch(() => cache.current.delete(i));
      cache.current.set(i, p);
    }
    return cache.current.get(i)!;
  }

  function hardStop() {
    run.current++;
    audioEl.current?.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setState("idle");
  }

  /** Bascule sur la voix du téléphone à partir du passage i (redécoupé en phrases courtes). */
  function fallbackToDevice(i: number, myRun: number, message: string) {
    setNote(message);
    mode.current = "device";
    chunks.current = chunkText(chunks.current.slice(i).join(" "), 220);
    playDevice(0, myRun);
  }

  function finish() {
    activeOwner = null;
    setState("idle");
  }

  async function playNatural(i: number, myRun: number) {
    if (myRun !== run.current) return;
    if (i >= chunks.current.length) return finish();
    pos.current = i;
    let url: string;
    try {
      url = await fetchChunk(i);
    } catch (e) {
      if (myRun !== run.current) return;
      return fallbackToDevice(i, myRun, (e as Error).message === "voiceQuota" ? t.audio.quotaFallback : t.audio.fallback);
    }
    if (myRun !== run.current) return;
    if (i + 1 < chunks.current.length) fetchChunk(i + 1).catch(() => undefined); // prépare la suite
    const a = (audioEl.current ??= new Audio());
    a.src = url;
    a.playbackRate = rateRef.current;
    (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    a.onended = () => playNatural(i + 1, myRun);
    a.onerror = () => { if (myRun === run.current) fallbackToDevice(i, myRun, t.audio.fallback); };
    try {
      await a.play();
      if (myRun === run.current) setState("playing");
    } catch {
      if (myRun === run.current) setState("paused"); // lecture bloquée par le navigateur : l'utilisateur relance
    }
  }

  function playDevice(i: number, myRun: number) {
    if (myRun !== run.current) return;
    if (!("speechSynthesis" in window)) { setNote(t.audio.unsupported); return finish(); }
    if (i >= chunks.current.length) return finish();
    pos.current = i;
    const lang = locale === "en" ? "en-US" : "fr-FR";
    const u = new SpeechSynthesisUtterance(chunks.current[i]);
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = rateRef.current;
    u.onend = () => playDevice(i + 1, myRun);
    u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled" && myRun === run.current) finish(); };
    window.speechSynthesis.speak(u);
    setState("playing");
  }

  function start() {
    hardStop();
    activeOwner = me.current;
    notify();
    const myRun = run.current;
    cache.current.forEach((p) => p.then(URL.revokeObjectURL, () => undefined));
    cache.current.clear();
    setNote(null);
    mode.current = "natural";
    // premier passage court : le son démarre vite, la suite est préparée pendant l'écoute
    const [first = "", ...rest] = chunkText(text, 200);
    chunks.current = [first, ...chunkText(rest.join(" "), 600)].filter(Boolean);
    setState("loading");
    playNatural(0, myRun);
  }

  function toggle() {
    if (state === "idle") return start();
    if (state === "loading") return;
    if (state === "playing") {
      if (mode.current === "natural") audioEl.current?.pause(); else window.speechSynthesis.pause();
      return setState("paused");
    }
    if (mode.current === "natural") audioEl.current?.play().catch(() => undefined); else window.speechSynthesis.resume();
    setState("playing");
  }

  function stop() {
    hardStop();
    activeOwner = null;
  }

  function changeRate() {
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    rateRef.current = RATES[next];
    if (mode.current === "natural") {
      if (audioEl.current) audioEl.current.playbackRate = RATES[next];
    } else if (state !== "idle") {
      // la voix du téléphone ne change pas de vitesse en cours de phrase : on reprend la phrase
      run.current++;
      window.speechSynthesis.cancel();
      playDevice(pos.current, run.current);
    }
  }

  if (!text.trim()) return null;
  const label = state === "loading" ? t.audio.loading : state === "playing" ? t.audio.pause : state === "paused" ? t.audio.resume : t.audio.listen;
  const Icon = state === "loading" ? Loader2 : state === "playing" ? Pause : state === "paused" ? Play : Volume2;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`} onClick={(e) => e.stopPropagation()}>
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={label}
          aria-busy={state === "loading"}
          className={compact ? "chip-action" : "btn-secondary"}
        >
          <Icon className={`h-4 w-4 ${state === "loading" ? "animate-spin" : ""}`} aria-hidden /> {label}
        </button>
        {state !== "idle" && (
          <>
            <button type="button" onClick={changeRate} className="chip-action px-3 tabular-nums" aria-label={t.audio.speed}>
              {RATES[rateIdx]}×
            </button>
            <button type="button" onClick={stop} className="chip-action w-10 justify-center px-0" aria-label={t.audio.stop}>
              <Square className="h-4 w-4" aria-hidden />
            </button>
          </>
        )}
      </div>
      {note && <p className="text-xs text-slate-500" role="status">{note}</p>}
      {note === t.audio.quotaFallback && <UpgradeLink />}
    </div>
  );
}
