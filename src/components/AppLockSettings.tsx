"use client";
import { useEffect, useState } from "react";
import { Fingerprint, ShieldCheck } from "lucide-react";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useI18n } from "@/lib/i18n/client";

async function ceremony(purpose: "register" | "unlock" | "disable", label?: string) {
  const o = await fetch("/api/lock/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose }) });
  if (!o.ok) throw new Error((await o.json().catch(() => ({})))?.error ?? "failed");
  const optionsJSON = await o.json();
  const response = purpose === "register" ? await startRegistration({ optionsJSON }) : await startAuthentication({ optionsJSON });
  const v = await fetch("/api/lock/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose, response, label }) });
  if (!v.ok) throw new Error((await v.json().catch(() => ({})))?.error ?? "failed");
}
export { ceremony as lockCeremony };

/** Profil → Sécurité : verrouiller l'application avec l'empreinte / le visage / le code du téléphone. */
export function AppLockSettings({ devices }: { devices: number }) {
  const { t } = useI18n();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [count, setCount] = useState(devices);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const P = window.PublicKeyCredential;
    if (!P?.isUserVerifyingPlatformAuthenticatorAvailable) return setSupported(false);
    P.isUserVerifyingPlatformAuthenticatorAvailable().then(setSupported, () => setSupported(false));
  }, []);

  async function run(purpose: "register" | "disable") {
    setBusy(true);
    setMsg(null);
    try {
      await ceremony(purpose, navigator.userAgent.match(/\(([^;)]+)/)?.[1]);
      setCount((c) => (purpose === "register" ? c + 1 : 0));
      setMsg({ ok: true, text: purpose === "register" ? t.lock.enabled : t.lock.disabled });
    } catch (e) {
      const name = (e as Error).name;
      setMsg({ ok: false, text: name === "NotAllowedError" || name === "AbortError" ? t.lock.cancelled : name === "InvalidStateError" ? t.lock.already : t.lock.error });
    } finally {
      setBusy(false);
    }
  }

  const on = count > 0;
  return (
    <section className="card space-y-3" data-testid="app-lock">
      <div className="flex items-start gap-3">
        <span className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${on ? "bg-emerald-50 text-emerald-600" : "bg-brand-50 text-brand-600"}`}>
          {on ? <ShieldCheck className="h-5 w-5" aria-hidden /> : <Fingerprint className="h-5 w-5" aria-hidden />}
        </span>
        <div>
          <h2 className="font-semibold">{t.lock.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{t.lock.desc}</p>
          <p className={`mt-2 text-sm font-semibold ${on ? "text-emerald-700" : "text-slate-500"}`} data-testid="lock-state">
            {on ? t.lock.stateOn.replace("{n}", String(count)) : t.lock.stateOff}
          </p>
        </div>
      </div>
      {supported === false && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.lock.unsupported}</p>}
      {supported && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => run("register")} data-testid="lock-enable">
            <Fingerprint className="h-4 w-4" aria-hidden /> {on ? t.lock.addDevice : t.lock.enable}
          </button>
          {on && <button type="button" className="btn-secondary" disabled={busy} onClick={() => run("disable")} data-testid="lock-disable">{t.lock.disable}</button>}
        </div>
      )}
      {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
    </section>
  );
}
