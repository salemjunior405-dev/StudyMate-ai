"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileUp, Type } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox, Spinner, postJson, useErr } from "./ui";

export function ImportForm({ userId, maxBytes, maxChars }: { userId: string; maxBytes: number; maxChars: number }) {
  const { t, locale } = useI18n();
  const toMsg = useErr();
  const router = useRouter();
  const [tab, setTab] = useState<"text" | "pdf">("text");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mb = (b: number) => `${Math.round(b / 1024 / 1024)} Mo`;

  function pickFile(f: File | null) {
    setError(null);
    if (!f) return setFile(null);
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) return setError(t.imp.notPdf);
    if (f.size > maxBytes) return setError(`${t.imp.tooBig} (${t.imp.max} ${mb(maxBytes)})`);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.pdf$/i, ""));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      let res: { id: string };
      if (tab === "text") {
        if (text.length > maxChars) return setError(t.err.tooLong);
        setStatus(t.common.loading);
        res = await postJson("/api/courses", { title: title.trim(), text });
      } else {
        if (!file) return;
        setStatus(t.imp.uploading);
        // Envoi direct vers le stockage privé (contourne la limite de taille des fonctions serveur).
        const path = `${userId}/${crypto.randomUUID()}.pdf`;
        const { error: upErr } = await createClient().storage.from("course-pdfs").upload(path, file, { contentType: "application/pdf" });
        if (upErr) {
          setStatus(null);
          return setError(upErr.message.toLowerCase().includes("size") ? t.err.tooLarge : t.err.generic);
        }
        setStatus(t.imp.extracting);
        res = await postJson("/api/courses", { title: title.trim(), storagePath: path });
      }
      router.push(`/courses/${res.id}`);
    } catch (err) {
      setStatus(null);
      setError(toMsg(err));
    }
  }

  const tabBtn = (k: "text" | "pdf", label: string, Icon: typeof Type) => (
    <button type="button" onClick={() => setTab(k)} className={`btn flex-1 ${tab === k ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`} aria-pressed={tab === k}>
      <Icon className="h-4 w-4" aria-hidden /> {label}
    </button>
  );

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-3xl font-extrabold tracking-tight">{t.imp.title}</h1>
      <div className="flex gap-1 rounded-2xl bg-white p-1.5 shadow-soft ring-1 ring-slate-200">
        {tabBtn("text", t.imp.tabText, Type)}
        {tabBtn("pdf", t.imp.tabPdf, FileUp)}
      </div>
      <div>
        <label className="label" htmlFor="title">{t.imp.courseTitle}</label>
        <input id="title" required maxLength={200} className="input" placeholder={t.imp.courseTitlePh} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      {tab === "text" ? (
        <div>
          <textarea aria-label={t.imp.textPh} required minLength={50} className="input min-h-72 font-mono text-sm" placeholder={t.imp.textPh} value={text} onChange={(e) => setText(e.target.value)} />
          <p className={`mt-1 text-xs ${text.length > maxChars ? "text-red-600" : "text-slate-500"}`}>
            {text.length.toLocaleString(locale)} / {maxChars.toLocaleString(locale)} {t.imp.chars}
          </p>
        </div>
      ) : (
        <label className="card flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed border-brand-200 py-10 text-center">
          <FileUp className="h-10 w-10 text-brand-500" aria-hidden />
          <span className="font-semibold text-brand-700">{file ? file.name : t.imp.pdfPick}</span>
          <span className="text-xs text-slate-500">{t.imp.pdfMax} : {mb(maxBytes)}</span>
          <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
        </label>
      )}
      <ErrorBox message={error} />
      {status && <Spinner label={status} />}
      <button type="submit" disabled={!!status || (tab === "pdf" && !file)} className="btn-primary w-full">{t.imp.submit}</button>
    </form>
  );
}
