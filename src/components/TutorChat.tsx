"use client";
import { ListenButton } from "./ListenButton";
import { Fragment, useEffect, useRef, useState } from "react";
import { Send, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox, errorMessage, ApiError, goUnlock } from "./ui";

type Msg = { id: string; role: "user" | "assistant"; content: string };
const ERR_MARK = "[[STUDYMATE_ERROR]]";

/** Rendu minimal et sûr : **gras**, retours à la ligne, mise en évidence des passages « hors cours ». */
/** Gras **…** affiché en gras ; *…*, `…` et __…__ affichés sans leurs symboles. */
function inline(text: string) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((p, j) =>
      p.startsWith("**") && p.endsWith("**") && p.length > 4
        ? <strong key={j}>{p.slice(2, -2)}</strong>
        : <Fragment key={j}>{p.replace(/__|`|(^|\s)\*(?=\S)|(?<=\S)\*(?=\s|$|[.,;:!?)])/g, "$1")}</Fragment>,
    );
}

/** Réponse du tuteur : les symboles de mise en forme (###, ---, *, `) ne sont jamais affichés tels quels. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((raw, i) => {
        const line = raw.replace(/\s+$/, "");
        if (/^\s*([-*_]\s*){3,}$/.test(line)) return <p key={i} className="h-2" />; // séparateur ---
        const heading = line.match(/^\s*#{1,6}\s*(.*)$/);
        if (heading) return heading[1].trim() ? <p key={i} className="mt-2 font-bold text-ink">{inline(heading[1].replace(/#+\s*$/, ""))}</p> : null;
        const bullet = line.match(/^(\s*)[*•]\s+(.*)$/);
        const content = bullet ? `${bullet[1]}- ${bullet[2]}` : line;
        const warn = content.includes("⚠️");
        return (
          <p key={i} className={`${content.trim() ? "" : "h-2"} ${warn ? "my-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-900" : ""}`}>
            {inline(content)}
          </p>
        );
      })}
    </>
  );
}

export function TutorChat({ courseId, plan, initial }: { courseId: string; plan: string; initial: Msg[] }) {
  const { t } = useI18n();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  // La conversation défile dans sa boîte, ajustée à l'espace libre : la page elle-même ne défile pas dans le vide.
  useEffect(() => {
    const fit = () => {
      const el = box.current, r = root.current;
      if (!el || !r) return;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const rect = el.getBoundingClientRect();
      const below = r.getBoundingClientRect().bottom - rect.bottom; // suggestions, champ, mentions
      const main = r.closest("main"), shell = main?.parentElement;
      const pad = (x: Element | null | undefined) => (x ? parseFloat(getComputedStyle(x).paddingBottom) || 0 : 0);
      const h = Math.floor(vh - (rect.top + window.scrollY) - below - pad(main) - pad(shell)) - 1;
      el.style.height = `${Math.max(140, h)}px`;
      el.scrollTop = el.scrollHeight;
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (root.current) ro.observe(root.current);
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); window.visualViewport?.removeEventListener("resize", fit); };
  }, []);

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy]); // busy : le bouton Écouter apparaît sous la dernière réponse

  async function ask(question: string) {
    question = question.trim();
    if (!question || busy) return;
    setError(null);
    setInput("");
    setBusy(true);
    const aid = crypto.randomUUID();
    setMsgs((m) => [...m, { id: crypto.randomUUID(), role: "user", content: question }, { id: aid, role: "assistant", content: "" }]);
    const update = (content: string) => setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, content } : x)));
    const fail = (msg: string) => {
      setMsgs((m) => m.filter((x) => x.id !== aid).slice(0, -1));
      setInput(question);
      setError(msg);
    };
    try {
      const res = await fetch("/api/ai/tutor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, question }) });
      if (res.status === 423) return goUnlock();
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        return fail(errorMessage(t, new ApiError(data?.error ?? "generic")));
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        if (acc.includes(ERR_MARK)) return fail(t.err.ai);
        update(acc);
      }
    } catch {
      fail(t.err.network);
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    const { error } = await createClient().from("tutor_messages").delete().eq("course_id", courseId);
    if (error) setError(t.err.generic);
    else setMsgs([]);
  }

  const quick = [t.tutor.simple, t.tutor.example, t.tutor.steps, t.tutor.hard];

  return (
    <div ref={root} className="flex flex-col gap-3">
      <div ref={box} className="card h-[40dvh] space-y-3 overflow-y-auto overscroll-contain p-4" aria-live="polite" data-testid="tutor-box">
        {msgs.length === 0 && <p className="text-sm text-slate-600">{t.tutor.intro}</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-800"}`} data-testid={`msg-${m.role}`}>
              {m.content ? <Rich text={m.content} /> : <span className="inline-flex gap-1"><span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" /><span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:150ms]" /><span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:300ms]" /></span>}
            </div>
          </div>
        ))}
        {!busy && (() => { const last = [...msgs].reverse().find((m) => m.role === "assistant" && m.content); return last ? <div className="flex"><ListenButton compact key={last.id} text={last.content} /></div> : null; })()}
      </div>
      <ErrorBox message={error} />
      <div className="flex flex-wrap gap-2">
        {quick.map((q) => (
          <button key={q} className="whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-medium text-brand-700 ring-1 ring-brand-200" onClick={() => ask(q)} disabled={busy}>{q}</button>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.tutor.ph} maxLength={4000} aria-label={t.tutor.ph} />
        <button className="btn-primary" disabled={busy || !input.trim()} aria-label={t.tutor.send}><Send className="h-4 w-4" aria-hidden /></button>
      </form>
      <div className="flex items-center justify-between text-xs text-slate-500">
        {plan === "free" ? <span>{t.tutor.premiumNote}</span> : <span />}
        {msgs.length > 0 && <button className="inline-flex items-center gap-1 hover:text-red-600" onClick={clear}><Trash2 className="h-3.5 w-3.5" aria-hidden /> {t.tutor.clear}</button>}
      </div>
    </div>
  );
}
