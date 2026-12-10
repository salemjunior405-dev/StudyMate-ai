"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { GraduationCap } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox } from "./ui";
import { PasswordInput } from "./PasswordInput";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(params.get("error") ? t.auth.linkExpired : params.get("reset") ? t.auth.resetDone : null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (mode === "signup" && password.length < 8) return setError(t.auth.weak);
    setBusy(true);
    const supabase = createClient();
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setError(error.code === "email_not_confirmed" ? t.auth.notConfirmed : t.auth.invalid);
          return;
        }
        const next = params.get("next");
        router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName.trim(), locale },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          setError(error.code === "user_already_exists" ? t.auth.exists : error.code === "weak_password" ? t.auth.weak : t.auth.generic);
          return;
        }
        if (data.session) {
          router.push("/dashboard");
          router.refresh();
        } else {
          setInfo(t.auth.checkEmail);
        }
      }
    } catch {
      setError(t.err.network);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-white px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-xl font-bold text-brand-700">
          <GraduationCap className="h-7 w-7" aria-hidden /> StudyMate AI
        </Link>
        <form onSubmit={submit} className="card space-y-4">
          <h1 className="text-xl font-bold">{mode === "login" ? t.auth.loginTitle : t.auth.signupTitle}</h1>
          {mode === "signup" && (
            <div>
              <label className="label" htmlFor="fullName">{t.auth.fullName}</label>
              <input id="fullName" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={120} />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">{t.auth.email}</label>
            <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div>
            <label className="label" htmlFor="password">{t.auth.password}</label>
            <PasswordInput id="password" value={password} onChange={setPassword} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "signup" && <p className="mt-1 text-xs text-slate-500">{t.auth.passwordHint}</p>}
            {mode === "login" && (
              <p className="mt-2 text-right text-sm">
                <Link href="/forgot-password" className="font-medium text-brand-700">{t.auth.forgot}</Link>
              </p>
            )}
          </div>
          <ErrorBox message={error} />
          {info && <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">{info}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? t.common.loading : mode === "login" ? t.auth.loginBtn : t.auth.signupBtn}
          </button>
          <p className="text-center text-sm text-slate-600">
            {mode === "login" ? t.auth.noAccount : t.auth.haveAccount}{" "}
            <Link href={mode === "login" ? "/signup" : "/login"} className="font-semibold text-brand-700">
              {mode === "login" ? t.nav.signup : t.nav.login}
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
