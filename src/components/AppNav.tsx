"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Upload, History, User, Crown, LogOut, GraduationCap } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { LanguageSwitch } from "./LanguageSwitch";

export function AppNav({ plan }: { plan: "free" | "premium" }) {
  const { t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const items = [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/courses/new", label: t.nav.newCourse, icon: Upload },
    { href: "/history", label: t.nav.history, icon: History },
    { href: "/profile", label: t.nav.profile, icon: User },
  ];
  const active = (href: string) => path === href || (href !== "/dashboard" && path.startsWith(href));

  async function logout() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-brand-700">
            <GraduationCap className="h-6 w-6" aria-hidden /> StudyMate AI
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {items.map((i) => (
              <Link key={i.href} href={i.href} className={`btn-ghost ${active(i.href) ? "bg-brand-50 text-brand-700" : ""}`}>
                <i.icon className="h-4 w-4" aria-hidden /> {i.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <Link href="/premium" className={`btn-ghost ${plan === "premium" ? "text-amber-600" : "text-brand-700"}`}>
              <Crown className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">{t.nav.premium}</span>
            </Link>
            <LanguageSwitch />
            <button onClick={logout} className="btn-ghost" aria-label={t.nav.logout} title={t.nav.logout}>
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </header>
      {/* Barre de navigation basse sur mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active(i.href) ? "text-brand-700" : "text-slate-500"}`}>
            <i.icon className="h-5 w-5" aria-hidden /> {i.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
