"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox } from "./ui";
import { PasswordInput } from "./PasswordInput";
import { AuthShell } from "./AuthShell";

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
        await fetch("/api/lock/after-login", { method: "POST" }).catch(() => undefined); // le mot de passe vaut déverrouillage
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
    <AuthShell title={mode === "login" ? t.auth.loginTitle : t.auth.signupTitle} subtitle={mode === "signup" ? t.home.trust1 + " · " + t.home.trust2 : t.slogan}>
      <form onSubmit={submit} className="space-y-5">
        {mode === "signup" && (
          <div>
            <label className="label" htmlFor="fullName">{t.auth.fullName}</label>
            <input id="fullName" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={120} />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">{t.auth.email}</label>
          <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label" htmlFor="password">{t.auth.password}</label>
            {mode === "login" && <Link href="/forgot-password" className="mb-1.5 text-sm font-semibold text-brand-700">{t.auth.forgot}</Link>}
          </div>
          <PasswordInput id="password" value={password} onChange={setPassword} autoComplete={mode === "login" ? "current-password" : "new-password"} />
          {mode === "signup" && <p className="mt-1.5 text-sm text-slate-500">{t.auth.passwordHint}</p>}
        </div>
        <ErrorBox message={error} />
        {info && <p role="status" className="rounded-xl bg-brand-50 p-3 text-brand-800 ring-1 ring-brand-100">{info}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full py-3.5 text-base">
          {busy ? t.common.loading : mode === "login" ? t.auth.loginBtn : t.auth.signupBtn}
        </button>
        <p className="text-center text-slate-600">
          {mode === "login" ? t.auth.noAccount : t.auth.haveAccount}{" "}
          <Link href={mode === "login" ? "/signup" : "/login"} className="font-bold text-brand-700">
            {mode === "login" ? t.nav.signup : t.nav.login}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
