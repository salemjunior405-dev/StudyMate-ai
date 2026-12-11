"use client";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/dict";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n, setLocaleCookie } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { STUDY_LEVELS } from "@/lib/plans";
import { ErrorBox } from "./ui";

export function ProfileForm({ email, initial }: { email: string; initial: { full_name: string; study_level: string; locale: string } }) {
  const { t } = useI18n();
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    setError(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return setError(t.err.generic);
    const { error } = await supabase.from("profiles").update({ full_name: form.full_name.trim().slice(0, 120), study_level: form.study_level, locale: form.locale }).eq("id", user.id);
    if (error) return setError(t.err.generic);
    setLocaleCookie(form.locale as Locale);
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="mx-auto max-w-lg space-y-5">
      <h1 className="text-3xl font-extrabold tracking-tight">{t.prof.title}</h1>
      <div className="card space-y-4">
        <div>
          <span className="label">{t.prof.email}</span>
          <p className="text-slate-700">{email}</p>
        </div>
        <div>
          <label className="label" htmlFor="name">{t.auth.fullName}</label>
          <input id="name" className="input" value={form.full_name} maxLength={120} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="level">{t.course.level}</label>
          <select id="level" className="input" value={form.study_level} onChange={(e) => setForm({ ...form, study_level: e.target.value })}>
            {STUDY_LEVELS.map((l) => <option key={l} value={l}>{t.levels[l]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="lang">{t.prof.language}</label>
          <select id="lang" className="input" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })}>
            {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
          </select>
        </div>
        <ErrorBox message={error} />
        {saved && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700">{t.prof.saved}</p>}
        <button className="btn-primary w-full">{t.prof.save}</button>
      </div>
      <div className="card">
        <h2 className="font-semibold">{t.prof.deleteData}</h2>
        <p className="mt-1 text-sm text-slate-600">{t.prof.deleteNote}</p>
      </div>
    </form>
  );
}
