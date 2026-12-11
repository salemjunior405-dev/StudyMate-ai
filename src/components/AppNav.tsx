"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Plus, History, User, Crown, LogOut, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { Plan } from "@/lib/plans";
import { LanguageSwitch } from "./LanguageSwitch";
import { Logo, LogoMark } from "./brand/Logo";

export function AppNav({ plan, name, email, expiresAt }: { plan: Plan; name: string; email: string; expiresAt: string | null }) {
  const { t, locale } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const items = [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/courses/new", label: t.nav.newCourse, icon: Plus },
    { href: "/history", label: t.nav.history, icon: History },
    { href: "/premium", label: t.nav.premium, icon: Crown },
    { href: "/profile", label: t.nav.profile, icon: User },
  ];
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [path]);
  const cur = pending ?? path;
  const active = (href: string) => cur === href || (href !== "/dashboard" && href !== "/courses/new" && cur.startsWith(href));
  const planName = plan === "premium_annual" ? t.plans.annual : plan === "premium" ? t.plans.monthly : t.plans.free;
  const initials = (name || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("");

  // Clavier ouvert (saisie dans un champ) : on cache la barre du bas, sinon elle recouvre le champ au-dessus du clavier.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: Element | null) =>
      !!el && (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el as HTMLElement).isContentEditable ||
        (el.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "range", "file", "color"].includes((el as HTMLInputElement).type)));
    const onIn = (e: FocusEvent) => { if (isField(e.target as Element)) setTyping(true); };
    const onOut = () => setTimeout(() => setTyping(isField(document.activeElement)), 0);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);
  // le clavier réduit la fenêtre : on garde le champ actif visible
  useEffect(() => {
    if (!typing) return;
    const keep = () => (document.activeElement as HTMLElement | null)?.scrollIntoView?.({ block: "nearest" });
    window.addEventListener("resize", keep);
    window.visualViewport?.addEventListener("resize", keep);
    return () => { window.removeEventListener("resize", keep); window.visualViewport?.removeEventListener("resize", keep); };
  }, [typing]);

  async function logout() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <>
      {/* Barre latérale (ordinateur) */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center px-5"><Link href="/dashboard" aria-label="ScolarIA"><Logo /></Link></div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {items.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              prefetch
              onClick={() => setPending(i.href)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] font-semibold transition ${
                active(i.href) ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-50 hover:text-ink"
              }`}
            >
              <i.icon className="h-5 w-5" aria-hidden /> {i.label}
            </Link>
          ))}
        </nav>
        {plan === "free" ? (
          <div className="mx-3 mb-3 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 p-4 text-white">
            <Sparkles className="h-5 w-5 text-amber-300" aria-hidden />
            <p className="mt-2 font-bold">{t.shell.upgradeTitle}</p>
            <p className="mt-1 text-sm text-brand-100">{t.shell.upgradeText}</p>
            <Link href="/premium" className="btn mt-3 w-full bg-white py-2 text-sm text-brand-800 hover:bg-brand-50">{t.shell.upgradeCta}</Link>
          </div>
        ) : (
          <div className="mx-3 mb-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
            <p className="flex items-center gap-2 font-bold text-amber-900"><Crown className="h-4 w-4" aria-hidden /> {planName}</p>
            {expiresAt && <p className="mt-1 text-sm text-amber-800">{t.shell.planActive} {new Date(expiresAt).toLocaleDateString(locale, { day: "numeric", month: "long" })}</p>}
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-slate-200 p-4">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{name || t.shell.account}</p>
            <p className="truncate text-xs text-slate-500">{email}</p>
          </div>
          <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-ink" aria-label={t.nav.logout} title={t.nav.logout}>
            <LogOut className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </aside>

      {/* En-tête (téléphone et tablette) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link href="/dashboard" aria-label="ScolarIA" className="flex items-center gap-2">
            <LogoMark className="h-8 w-8" />
            <span className="font-extrabold tracking-tight">Scolar<span className="text-brand-600">IA</span></span>
          </Link>
          <div className="flex items-center gap-1.5">
            <LanguageSwitch />
            <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={t.nav.logout} title={t.nav.logout}>
              <LogOut className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      {/* Barre du haut ordinateur : langue */}
      <div className="fixed end-6 top-4 z-30 hidden lg:block"><LanguageSwitch /></div>

      {/* Barre de navigation basse (téléphone) */}
      <nav data-testid="bottom-nav" className={`${typing ? "hidden" : ""} fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden`}>
        <div className="grid grid-cols-5 items-end">
          {items.map((i) => {
            const isImport = i.href === "/courses/new";
            return (
              <Link
                key={i.href}
                href={i.href}
                prefetch
                onClick={() => setPending(i.href)}
                aria-current={active(i.href) ? "page" : undefined}
                className={`flex flex-col items-center gap-1 pb-2 pt-2.5 text-[0.72rem] font-semibold ${active(i.href) ? "text-brand-700" : "text-slate-500"}`}
              >
                {isImport ? (
                  <span className="-mt-7 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lift ring-4 ring-white">
                    <i.icon className="h-7 w-7" aria-hidden />
                  </span>
                ) : (
                  <i.icon className={`h-6 w-6 ${i.href === "/premium" && plan !== "free" ? "text-amber-500" : ""}`} aria-hidden />
                )}
                <span className="max-w-full truncate px-0.5">{i.href === "/dashboard" ? t.nav.home : i.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
